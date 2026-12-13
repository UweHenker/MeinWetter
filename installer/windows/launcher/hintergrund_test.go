package main

import (
	"bytes"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

// baueStarter baut den Starter in ein temporäres Verzeichnis. Fehlt der
// Vite-Build in web/, wird für den Test eine minimale index.html angelegt.
func baueStarter(t *testing.T) string {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("--hintergrund wird unter Windows nicht verwendet")
	}
	if _, err := exec.LookPath("go"); err != nil {
		t.Skip("go nicht im PATH")
	}
	index := filepath.Join("web", "index.html")
	if _, err := os.Stat(index); os.IsNotExist(err) {
		if err := os.WriteFile(index, []byte("<title>MeinWetter</title>"), 0o644); err != nil {
			t.Fatal(err)
		}
		defer os.Remove(index)
	}
	programm := filepath.Join(t.TempDir(), "meinwetter-test")
	ausgabe, err := exec.Command("go", "build", "-o", programm, ".").CombinedOutput()
	if err != nil {
		t.Fatalf("go build: %v\n%s", err, ausgabe)
	}
	return programm
}

func freierPort(t *testing.T) string {
	t.Helper()
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	_, port, _ := net.SplitHostPort(l.Addr().String())
	return port
}

// starte führt den Starter mit eigenem Cache-Verzeichnis aus (für das Log).
func starte(t *testing.T, programm, cache string, args ...string) (int, string) {
	t.Helper()
	cmd := exec.Command(programm, args...)
	cmd.Env = append(os.Environ(), "XDG_CACHE_HOME="+cache, "HOME="+cache, "MEINWETTER_PORT=",
		"MEINWETTER_OHNE_DIALOG=1")
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	fertig := make(chan error, 1)
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	go func() { fertig <- cmd.Wait() }()
	select {
	case <-fertig:
	case <-time.After(30 * time.Second):
		_ = cmd.Process.Kill()
		t.Fatalf("%v hat sich nicht beendet", args)
	}
	return cmd.ProcessState.ExitCode(), stderr.String()
}

// TC-17.1, TC-17.2: Der Starter kehrt sofort zurück, der Server läuft
// abgelöst weiter; ein zweiter Start nutzt ihn, --stop beendet ihn.
func TestHintergrundStartZweitstartUndStopp(t *testing.T) {
	programm := baueStarter(t)
	cache := t.TempDir()
	port := freierPort(t)
	basisURL := "http://localhost:" + port
	client := &http.Client{Timeout: 2 * time.Second}
	t.Cleanup(func() { stoppeLaufendeInstanz(client, basisURL) })

	if code, fehlertext := starte(t, programm, cache, "--hintergrund", "--no-browser", "--port", port); code != 0 {
		t.Fatalf("Erster Start: Exit-Code %d, %s", code, fehlertext)
	}
	if !istMeinWetter(client, basisURL) {
		t.Fatal("Server antwortet nach dem Ende des Starters nicht")
	}
	resp, err := client.Get(basisURL + "/rueckblick")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("/rueckblick: %v %v", resp, err)
	}
	resp.Body.Close()

	if code, fehlertext := starte(t, programm, cache, "--hintergrund", "--no-browser", "--port", port); code != 0 {
		t.Fatalf("Zweiter Start: Exit-Code %d, %s", code, fehlertext)
	}
	if !istMeinWetter(client, basisURL) {
		t.Fatal("Server nach dem zweiten Start nicht erreichbar")
	}

	if code, _ := starte(t, programm, cache, "--stop", "--port", port); code != 0 {
		t.Fatalf("--stop: Exit-Code %d", code)
	}
	frist := time.Now().Add(5 * time.Second)
	for istMeinWetter(client, basisURL) {
		if time.Now().After(frist) {
			t.Fatal("Server läuft nach --stop weiter")
		}
		time.Sleep(100 * time.Millisecond)
	}
	if l, err := lauscheLokal(port); err != nil {
		t.Fatalf("Port nach --stop nicht frei: %v", err)
	} else {
		l.Close()
	}

	logInhalt, _ := os.ReadFile(testLogPfad(cache))
	if !bytes.Contains(logInhalt, []byte("Server im Hintergrund gestartet")) {
		t.Errorf("Log unvollständig:\n%s", logInhalt)
	}
}

// TC-17.3: Ein fremdes Programm belegt den Port.
func TestHintergrundPortBelegt(t *testing.T) {
	programm := baueStarter(t)
	fremd, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer fremd.Close()
	go http.Serve(fremd, http.NotFoundHandler()) //nolint:errcheck
	_, port, _ := net.SplitHostPort(fremd.Addr().String())

	code, fehlertext := starte(t, programm, t.TempDir(), "--hintergrund", "--no-browser", "--port", port)
	if code != 1 {
		t.Fatalf("Exit-Code %d, erwartet 1", code)
	}
	if !bytes.Contains([]byte(fehlertext), []byte("Port "+port+" ist durch ein anderes Programm belegt")) {
		t.Errorf("Meldung fehlt: %q", fehlertext)
	}
}

// testLogPfad entspricht os.UserCacheDir() mit HOME bzw. XDG_CACHE_HOME = cache.
func testLogPfad(cache string) string {
	if runtime.GOOS == "darwin" {
		return filepath.Join(cache, "Library", "Caches", "MeinWetter", "starter.log")
	}
	return filepath.Join(cache, "MeinWetter", "starter.log")
}
