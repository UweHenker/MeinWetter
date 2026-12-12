// MeinWetter-Starter für Windows.
//
// Die Web-App ist eine reine Browser-Anwendung ohne eigenes Backend. Damit sie
// nach der Installation ohne Node.js, Internet-Hosting oder Admin-Rechte läuft,
// bettet dieser Starter den Vite-Build (Ordner web/) ein, stellt ihn unter
// http://localhost:<Port> bereit und öffnet den Standardbrowser.
// localhost gilt als sicherer Kontext, daher funktionieren GPS (Geolocation)
// und später der Service Worker (PWA).
package main

import (
	"context"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

//go:embed all:web
var eingebettet embed.FS

// Fester Standard-Port: Der Browser speichert Favoriten und Einstellungen je
// Origin (Host + Port). Ein wechselnder Port würde sie „vergessen“.
const standardPort = "47321"

func main() {
	port := flag.String("port", umgebungOder("MEINWETTER_PORT", standardPort), "lokaler Port")
	stop := flag.Bool("stop", false, "laufende Instanz beenden")
	ohneBrowser := flag.Bool("no-browser", false, "Browser nicht öffnen")
	flag.Parse()

	richteLogEin()
	basisURL := "http://localhost:" + *port
	client := &http.Client{Timeout: 2 * time.Second}

	if *stop {
		if stoppeLaufendeInstanz(client, basisURL) {
			log.Println("Laufende Instanz beendet.")
		}
		return
	}

	webFS, err := fs.Sub(eingebettet, "web")
	if err != nil {
		fehler("Interner Fehler: %v", err)
	}
	if _, err := fs.Stat(webFS, "index.html"); err != nil {
		fehler("Die Web-App fehlt im Starter (web/index.html). Bitte das Installationspaket neu bauen.")
	}

	listener, err := lauscheLokal(*port)
	if err != nil {
		if istMeinWetter(client, basisURL) {
			// Zweiter Start: Server läuft schon, nur den Browser öffnen.
			if !*ohneBrowser {
				oeffneBrowser(basisURL + "/")
			}
			return
		}
		fehler("MeinWetter kann nicht starten: Port %s ist durch ein anderes Programm belegt.\n\n"+
			"Abhilfe: Umgebungsvariable MEINWETTER_PORT auf einen freien Port setzen.", *port)
	}

	ctx, beenden := context.WithCancel(context.Background())
	server := &http.Server{
		Handler:           neuerHandler(webFS, *port, beenden),
		ReadHeaderTimeout: 10 * time.Second,
	}
	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_ = server.Shutdown(shutdownCtx)
	}()

	log.Printf("MeinWetter läuft unter %s/", basisURL)
	if !*ohneBrowser {
		oeffneBrowser(basisURL + "/")
	}
	if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		fehler("Serverfehler: %v", err)
	}
	log.Println("MeinWetter beendet.")
}

func umgebungOder(name, standard string) string {
	if wert := os.Getenv(name); wert != "" {
		return wert
	}
	return standard
}

// richteLogEin schreibt nach %LOCALAPPDATA%\MeinWetter\starter.log, weil die
// Windows-GUI-Anwendung keine Konsole hat.
func richteLogEin() {
	verzeichnis, err := os.UserCacheDir()
	if err != nil {
		return
	}
	verzeichnis = filepath.Join(verzeichnis, "MeinWetter")
	if err := os.MkdirAll(verzeichnis, 0o755); err != nil {
		return
	}
	datei, err := os.OpenFile(filepath.Join(verzeichnis, "starter.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return
	}
	log.SetOutput(datei)
}

func fehler(format string, args ...any) {
	text := fmt.Sprintf(format, args...)
	log.Println(text)
	zeigeFehler(text)
	os.Exit(1)
}
