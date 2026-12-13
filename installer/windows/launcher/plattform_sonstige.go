//go:build !windows && !darwin

package main

import (
	"os/exec"
)

// Nur für Entwicklung und Tests unter Linux.
const hintergrundStandard = false

func oeffneBrowser(url string) {
	_ = exec.Command("xdg-open", url).Start()
}

// zeigeFehler: Die Meldung steht bereits auf stderr (siehe fehler).
func zeigeFehler(string) {}
