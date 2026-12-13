package main

import (
	"log"
	"net/http"
	"os"
	"os/exec"
	"time"
)

// Wartezeit, bis der abgelöste Server auf Anfragen antwortet.
const startWartezeit = 15 * time.Second

// starteImHintergrund startet den Server als abgelösten Prozess
// (`<Programm> --dienst`), wartet, bis er antwortet, öffnet den Browser und
// kehrt zurück. Läuft bereits eine Instanz, wird nur der Browser geöffnet.
//
// Hintergrund (macOS): Ein App-Bundle, dessen Prozess weiterläuft, gilt für
// macOS als „geöffnet“. Ein erneuter Doppelklick würde dann nichts tun, weil
// der Go-Starter keine Cocoa-Ereignisse verarbeitet. Endet der Starter sofort,
// führt jeder Doppelklick ihn erneut aus.
func starteImHintergrund(client *http.Client, basisURL, port string, ohneBrowser bool) {
	if !istMeinWetter(client, basisURL) {
		// Port vorab prüfen, damit die Meldung vom sichtbaren Starter kommt.
		listener, err := lauscheLokal(port)
		if err != nil {
			fehler("MeinWetter kann nicht starten: Port %s ist durch ein anderes Programm belegt.\n\n"+
				"Abhilfe: Umgebungsvariable MEINWETTER_PORT auf einen freien Port setzen.", port)
		}
		_ = listener.Close()

		programm, err := os.Executable()
		if err != nil {
			fehler("Interner Fehler: %v", err)
		}
		cmd := exec.Command(programm, "--dienst", "--no-browser", "--port", port)
		cmd.Stdin, cmd.Stdout, cmd.Stderr = nil, nil, nil
		loeseAb(cmd)
		if err := cmd.Start(); err != nil {
			fehler("MeinWetter kann den Server nicht starten: %v", err)
		}
		log.Printf("Server im Hintergrund gestartet (PID %d).", cmd.Process.Pid)

		beendet := make(chan error, 1)
		go func() { beendet <- cmd.Wait() }()
		if !warteAufServer(client, basisURL, beendet) {
			fehler("MeinWetter konnte nicht gestartet werden.\n\nDetails stehen im Protokoll:\n%s", logPfad())
		}
	}

	log.Printf("MeinWetter läuft unter %s/", basisURL)
	if !ohneBrowser {
		oeffneBrowser(basisURL + "/")
	}
}

// warteAufServer prüft, bis der Server antwortet, der Prozess endet oder die
// Wartezeit abläuft.
func warteAufServer(client *http.Client, basisURL string, beendet <-chan error) bool {
	frist := time.After(startWartezeit)
	takt := time.NewTicker(100 * time.Millisecond)
	defer takt.Stop()
	for {
		select {
		case err := <-beendet:
			log.Printf("Server vorzeitig beendet: %v", err)
			return false
		case <-frist:
			log.Println("Server antwortet nicht.")
			return false
		case <-takt.C:
			if istMeinWetter(client, basisURL) {
				return true
			}
		}
	}
}
