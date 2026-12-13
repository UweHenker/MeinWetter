//go:build !windows

package main

import (
	"os/exec"
	"syscall"
)

// loeseAb startet den Prozess in einer eigenen Sitzung, damit er das Ende des
// Starters (und das Schließen eines Terminals) überlebt.
func loeseAb(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
}
