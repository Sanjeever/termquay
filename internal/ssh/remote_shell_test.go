package ssh

import "testing"

func TestRemoteShellAllowlist(t *testing.T) {
	for shell, expected := range map[string]string{"": "", "cmd": "cmd.exe /D", "powershell": "powershell.exe -NoLogo", "pwsh": "pwsh.exe -NoLogo"} {
		command, err := shellCommand(shell)
		if err != nil || command != expected {
			t.Fatal(command, err)
		}
	}
	if _, err := shellCommand("cmd & echo unexpected"); err == nil {
		t.Fatal("accepted arbitrary command")
	}
}
