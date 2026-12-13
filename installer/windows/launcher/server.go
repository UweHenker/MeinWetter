package main

import (
	"io/fs"
	"mime"
	"net"
	"net/http"
	"path"
	"strings"
)

// Kennung, an der eine zweite Instanz erkennt, dass auf dem Port bereits
// MeinWetter läuft (und nicht ein fremdes Programm).
const statusKennung = "MeinWetter"

// Pfade der Verwaltungs-Endpunkte. Sie liegen unter einem Präfix, das die
// Web-App selbst nie verwendet.
const (
	statusPfad = "/__meinwetter/status"
	stopPfad   = "/__meinwetter/stop"
	// Der Stopp verlangt diesen Header. Eine fremde Webseite kann ihn nur mit
	// einem CORS-Preflight senden, den der Server nicht beantwortet.
	stopHeader = "X-MeinWetter"
)

func init() {
	// MW-13: PWA-Dateien mit korrektem Typ ausliefern (nosniff ist gesetzt).
	_ = mime.AddExtensionType(".webmanifest", "application/manifest+json")
	_ = mime.AddExtensionType(".js", "text/javascript; charset=utf-8")
}

// neuerHandler liefert die gebaute Web-App aus webFS aus.
//   - Nur Anfragen mit Host localhost/127.0.0.1 auf dem eigenen Port werden
//     angenommen (Schutz vor DNS-Rebinding).
//   - Unbekannte Pfade ohne Dateiendung liefern index.html (Single-Page-App).
//   - stop wird bei POST /__meinwetter/stop aufgerufen.
func neuerHandler(webFS fs.FS, port string, stop func()) http.Handler {
	dateien := http.FileServerFS(webFS)
	erlaubteHosts := map[string]bool{
		"localhost:" + port: true,
		"127.0.0.1:" + port: true,
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !erlaubteHosts[strings.ToLower(r.Host)] {
			http.Error(w, "Unbekannter Host", http.StatusMisdirectedRequest)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")

		switch r.URL.Path {
		case statusPfad:
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			_, _ = w.Write([]byte(statusKennung))
			return
		case stopPfad:
			if r.Method != http.MethodPost || r.Header.Get(stopHeader) != "stop" {
				http.Error(w, "Nicht erlaubt", http.StatusForbidden)
				return
			}
			w.WriteHeader(http.StatusNoContent)
			if stop != nil {
				go stop()
			}
			return
		}

		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "Methode nicht erlaubt", http.StatusMethodNotAllowed)
			return
		}

		name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		if name == "" {
			name = "index.html"
		}
		if _, err := fs.Stat(webFS, name); err != nil {
			if path.Ext(name) != "" {
				http.NotFound(w, r)
				return
			}
			// Client-seitige Route (z. B. /rueckblick) → index.html
			r = r.Clone(r.Context())
			r.URL.Path = "/"
			name = "index.html"
		}

		if strings.HasPrefix(name, "assets/") {
			// Vite versieht diese Dateien mit einem Inhalts-Hash.
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		dateien.ServeHTTP(w, r)
	})
}

// istMeinWetter prüft, ob unter adresse bereits eine MeinWetter-Instanz läuft.
func istMeinWetter(client *http.Client, basisURL string) bool {
	resp, err := client.Get(basisURL + statusPfad)
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	buf := make([]byte, len(statusKennung))
	n, _ := resp.Body.Read(buf)
	return resp.StatusCode == http.StatusOK && string(buf[:n]) == statusKennung
}

// stoppeLaufendeInstanz beendet eine laufende Instanz. Liefert true, wenn
// eine Instanz den Stopp bestätigt hat.
func stoppeLaufendeInstanz(client *http.Client, basisURL string) bool {
	req, err := http.NewRequest(http.MethodPost, basisURL+stopPfad, nil)
	if err != nil {
		return false
	}
	req.Header.Set(stopHeader, "stop")
	resp, err := client.Do(req)
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode == http.StatusNoContent
}

// lauscheLokal öffnet den Port ausschließlich auf der Loopback-Schnittstelle,
// damit die App aus dem Netzwerk nicht erreichbar ist und keine
// Firewall-Abfrage erscheint.
func lauscheLokal(port string) (net.Listener, error) {
	return net.Listen("tcp", net.JoinHostPort("127.0.0.1", port))
}
