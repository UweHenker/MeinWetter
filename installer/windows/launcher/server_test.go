package main

import (
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"testing/fstest"
	"time"
)

const testPort = "47321"

func testFS() fstest.MapFS {
	return fstest.MapFS{
		"index.html":           {Data: []byte("<title>MeinWetter</title>")},
		"assets/app-abc.js":    {Data: []byte("console.log(1)")},
		"favicon.svg":          {Data: []byte("<svg/>")},
		"manifest.webmanifest": {Data: []byte(`{"name":"MeinWetter"}`)},
		"sw.js":                {Data: []byte("self.addEventListener")},
	}
}

func anfrage(t *testing.T, h http.Handler, methode, pfad, host string, header map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(methode, pfad, nil)
	req.Host = host
	for k, v := range header {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// TC-16.1: Startseite, Assets und SPA-Routen werden ausgeliefert.
func TestLiefertWebApp(t *testing.T) {
	h := neuerHandler(testFS(), testPort, nil)
	host := "localhost:" + testPort

	faelle := []struct {
		pfad, enthaelt, cache string
		status                int
	}{
		{"/", "MeinWetter", "no-cache", 200},
		{"/rueckblick", "MeinWetter", "no-cache", 200},
		{"/assets/app-abc.js", "console.log", "immutable", 200},
		{"/favicon.svg", "<svg/>", "no-cache", 200},
		{"/fehlt.js", "", "", 404},
	}
	for _, f := range faelle {
		rec := anfrage(t, h, http.MethodGet, f.pfad, host, nil)
		if rec.Code != f.status {
			t.Errorf("%s: Status %d, erwartet %d", f.pfad, rec.Code, f.status)
			continue
		}
		body, _ := io.ReadAll(rec.Body)
		if f.enthaelt != "" && !strings.Contains(string(body), f.enthaelt) {
			t.Errorf("%s: Body %q enthält nicht %q", f.pfad, body, f.enthaelt)
		}
		if f.cache != "" && !strings.Contains(rec.Header().Get("Cache-Control"), f.cache) {
			t.Errorf("%s: Cache-Control %q, erwartet %q", f.pfad, rec.Header().Get("Cache-Control"), f.cache)
		}
	}
}

// MW-13: Manifest und Service Worker mit passendem Content-Type.
func TestPwaDateien(t *testing.T) {
	h := neuerHandler(testFS(), testPort, nil)
	host := "localhost:" + testPort
	for pfad, typ := range map[string]string{
		"/manifest.webmanifest": "application/manifest+json",
		"/sw.js":                "text/javascript",
	} {
		rec := anfrage(t, h, http.MethodGet, pfad, host, nil)
		if rec.Code != 200 || !strings.HasPrefix(rec.Header().Get("Content-Type"), typ) {
			t.Errorf("%s: Status %d, Content-Type %q, erwartet %q", pfad, rec.Code, rec.Header().Get("Content-Type"), typ)
		}
	}
}

// TC-16.2: Fremde Host-Header (DNS-Rebinding) werden abgewiesen.
func TestFremderHostWirdAbgewiesen(t *testing.T) {
	h := neuerHandler(testFS(), testPort, nil)
	for _, host := range []string{"evil.example:" + testPort, "localhost:1234", "192.168.0.5:" + testPort} {
		if rec := anfrage(t, h, http.MethodGet, "/", host, nil); rec.Code != http.StatusMisdirectedRequest {
			t.Errorf("Host %s: Status %d, erwartet 421", host, rec.Code)
		}
	}
	if rec := anfrage(t, h, http.MethodGet, "/", "127.0.0.1:"+testPort, nil); rec.Code != 200 {
		t.Errorf("127.0.0.1: Status %d, erwartet 200", rec.Code)
	}
}

// TC-16.3: Stopp nur per POST mit eigenem Header.
func TestStopNurMitHeader(t *testing.T) {
	var gestoppt atomic.Int32
	h := neuerHandler(testFS(), testPort, func() { gestoppt.Add(1) })
	host := "localhost:" + testPort

	if rec := anfrage(t, h, http.MethodGet, stopPfad, host, nil); rec.Code != http.StatusForbidden {
		t.Errorf("GET stop: Status %d, erwartet 403", rec.Code)
	}
	if rec := anfrage(t, h, http.MethodPost, stopPfad, host, nil); rec.Code != http.StatusForbidden {
		t.Errorf("POST ohne Header: Status %d, erwartet 403", rec.Code)
	}
	time.Sleep(20 * time.Millisecond)
	if gestoppt.Load() != 0 {
		t.Fatal("Stopp ohne Header ausgelöst")
	}
	if rec := anfrage(t, h, http.MethodPost, stopPfad, host, map[string]string{stopHeader: "stop"}); rec.Code != http.StatusNoContent {
		t.Errorf("POST mit Header: Status %d, erwartet 204", rec.Code)
	}
	time.Sleep(20 * time.Millisecond)
	if gestoppt.Load() != 1 {
		t.Fatal("Stopp nicht ausgelöst")
	}
}

// TC-16.4: Zweite Instanz erkennt die erste; Stopp über das Netz funktioniert.
func TestEinzelinstanzUndStopp(t *testing.T) {
	listener, err := lauscheLokal("0")
	if err != nil {
		t.Fatal(err)
	}
	port := portVon(listener.Addr().String())
	gestoppt := make(chan struct{})
	server := &http.Server{Handler: neuerHandler(testFS(), port, func() { close(gestoppt) })}
	go func() { _ = server.Serve(listener) }()
	defer server.Close()

	if _, err := lauscheLokal(port); err == nil {
		t.Fatal("Port hätte belegt sein müssen")
	}
	client := &http.Client{Timeout: 2 * time.Second}
	basis := "http://localhost:" + port
	if !istMeinWetter(client, basis) {
		t.Fatal("Laufende Instanz nicht erkannt")
	}
	if istMeinWetter(client, "http://localhost:1") {
		t.Fatal("Fremder/leerer Port als MeinWetter erkannt")
	}
	if !stoppeLaufendeInstanz(client, basis) {
		t.Fatal("Stopp nicht bestätigt")
	}
	select {
	case <-gestoppt:
	case <-time.After(time.Second):
		t.Fatal("Stopp-Funktion nicht aufgerufen")
	}
}

// Der Server lauscht nur auf Loopback.
func TestNurLoopback(t *testing.T) {
	listener, err := lauscheLokal("0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	if adr := listener.Addr().String(); !strings.Contains(adr, "127.0.0.1:") {
		t.Fatalf("Adresse %s ist nicht Loopback", adr)
	}
}

func portVon(adresse string) string {
	_, port, _ := net.SplitHostPort(adresse)
	return port
}
