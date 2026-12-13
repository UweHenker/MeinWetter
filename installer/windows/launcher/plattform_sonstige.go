//go:build !windows && !darwin

package main

import (
	"fmt"
	"os"
	"os/exec"
)

// Nur für Entwicklung und Tests unter Linux.
const hintergrundStandard = false

func oeffneBrowser(url string) {
	_ = exec.Command("xdg-open", url).Start()
}

func zeigeFehler(text string) {
	fmt.Fprintln(os.Stderr, text)
}
