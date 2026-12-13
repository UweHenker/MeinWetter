//go:build windows

package main

import (
	"os/exec"
	"syscall"
	"unsafe"
)

// Unter Windows bleibt der Starter selbst der Server (Startmenü „MeinWetter
// beenden“ ruft --stop auf).
const hintergrundStandard = false

func oeffneBrowser(url string) {
	_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
}

func zeigeFehler(text string) {
	user32 := syscall.NewLazyDLL("user32.dll")
	messageBox := user32.NewProc("MessageBoxW")
	titel, _ := syscall.UTF16PtrFromString("MeinWetter")
	nachricht, _ := syscall.UTF16PtrFromString(text)
	const mbOK, mbIconError = 0x0, 0x10
	_, _, _ = messageBox.Call(0, uintptr(unsafe.Pointer(nachricht)), uintptr(unsafe.Pointer(titel)), mbOK|mbIconError)
}
