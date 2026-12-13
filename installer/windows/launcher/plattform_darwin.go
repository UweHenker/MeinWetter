//go:build darwin

package main

import (
	"os/exec"
)

// Unter macOS läuft der Server immer abgelöst (siehe hintergrund.go).
const hintergrundStandard = true

func oeffneBrowser(url string) {
	_ = exec.Command("/usr/bin/open", url).Start()
}

// zeigeFehler zeigt einen macOS-Dialog. Der Text wird als Argument übergeben,
// nicht in das AppleScript eingesetzt, damit Anführungszeichen nichts kaputt
// machen.
func zeigeFehler(text string) {
	_ = exec.Command("/usr/bin/osascript",
		"-e", "on run argv",
		"-e", `display dialog (item 1 of argv) with title "MeinWetter" buttons {"OK"} default button "OK" with icon stop`,
		"-e", "end run",
		text,
	).Run()
}
