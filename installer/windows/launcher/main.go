// MeinWetter-Starter für Windows und macOS.
//
// Die Web-App ist eine reine Browser-Anwendung ohne eigenes Backend. Damit sie
// nach der Installation ohne Node.js, Internet-Hosting oder Admin-Rechte läuft,
// bettet dieser Starter den Vite-Build (Ordner web/) ein, stellt ihn unter
// http://localhost:<Port> bereit und öffnet den Standardbrowser.
// localhost gilt als sicherer Kontext, daher funktionieren GPS (Geolocation)
// und später der Service Worker (PWA).
//
// Unter macOS löst sich der Server als Hintergrundprozess ab (siehe
// hintergrund.go), damit ein erneuter Doppelklick auf die App wieder ausgeführt
// wird und nur den Browser öffnet.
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
	hintergrund := flag.Bool("hintergrund", hintergrundStandard,
		"Server als abgelösten Hintergrundprozess starten und sofort zurückkehren")
	dienst := flag.Bool("dienst", false, "intern: als abgelöster Server laufen")
	flag.Parse()

	// Der abgelöste Server zeigt keine Dialoge; Fehler meldet der Starter,
	// der auf ihn wartet.
	richteLogEin()
	// MEINWETTER_OHNE_DIALOG=1 unterdrückt Dialoge in automatisierten Tests,
	// in denen niemand „OK“ klicken kann.
	ohneDialog = *dienst || os.Getenv("MEINWETTER_OHNE_DIALOG") == "1"
	basisURL := "http://localhost:" + *port
	client := &http.Client{Timeout: 2 * time.Second}

	if *stop {
		if stoppeLaufendeInstanz(client, basisURL) {
			log.Println("Laufende Instanz beendet.")
		}
		return
	}

	if *hintergrund && !*dienst {
		starteImHintergrund(client, basisURL, *port, *ohneBrowser)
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

// richteLogEin schreibt nach %LOCALAPPDATA%\MeinWetter\starter.log (Windows)
// bzw. ~/Library/Caches/MeinWetter/starter.log (macOS), weil die
// GUI-Anwendung keine Konsole hat. Starter, abgelöster Server und --stop
// schreiben in dieselbe Datei, daher wird angehängt und erst ab
// maxLogGroesse geleert.
func richteLogEin() {
	verzeichnis, err := os.UserCacheDir()
	if err != nil {
		return
	}
	verzeichnis = filepath.Join(verzeichnis, "MeinWetter")
	if err := os.MkdirAll(verzeichnis, 0o755); err != nil {
		return
	}
	pfad := logDatei(verzeichnis)
	modus := os.O_CREATE | os.O_WRONLY | os.O_APPEND
	if info, err := os.Stat(pfad); err == nil && info.Size() > maxLogGroesse {
		modus |= os.O_TRUNC
	}
	datei, err := os.OpenFile(pfad, modus, 0o644)
	if err != nil {
		return
	}
	log.SetOutput(datei)
}

const maxLogGroesse = 1 << 20 // 1 MiB

func logDatei(verzeichnis string) string {
	return filepath.Join(verzeichnis, "starter.log")
}

// logPfad liefert den Pfad des Logs für Fehlermeldungen.
func logPfad() string {
	verzeichnis, err := os.UserCacheDir()
	if err != nil {
		return "starter.log"
	}
	return logDatei(filepath.Join(verzeichnis, "MeinWetter"))
}

// ohneDialog unterdrückt Fehlerdialoge (abgelöster Server).
var ohneDialog bool

func fehler(format string, args ...any) {
	text := fmt.Sprintf(format, args...)
	log.Println(text)
	fmt.Fprintln(os.Stderr, text)
	if !ohneDialog {
		zeigeFehler(text)
	}
	os.Exit(1)
}
