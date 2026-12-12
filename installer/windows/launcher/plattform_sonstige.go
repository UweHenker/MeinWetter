//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
	"runtime"
)

// Nur für Entwicklung und Tests unter Linux/macOS.
func oeffneBrowser(url string) {
	programm := "xdg-open"
	if runtime.GOOS == "darwin" {
		programm = "open"
	}
	_ = exec.Command(programm, url).Start()
}

func zeigeFehler(text string) {
	fmt.Fprintln(os.Stderr, text)
}
