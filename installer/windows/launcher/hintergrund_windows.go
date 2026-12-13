//go:build windows

package main

import (
	"os/exec"
	"syscall"
)

// loeseAb startet den Prozess ohne Konsole und in einer eigenen Prozessgruppe.
// Unter Windows wird --hintergrund standardmäßig nicht verwendet.
func loeseAb(cmd *exec.Cmd) {
	const detachedProcess = 0x00000008
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CreationFlags: detachedProcess | syscall.CREATE_NEW_PROCESS_GROUP,
	}
}
