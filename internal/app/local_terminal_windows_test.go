//go:build windows

package app

import (
	"bytes"
	"encoding/hex"
	"encoding/json"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
	"unsafe"

	pty "github.com/aymanbagabas/go-pty"
	"golang.org/x/sys/windows"
)

func TestLocalPowerShellIntegrationPTY(t *testing.T) {
	path, err := exec.LookPath("pwsh.exe")
	if err != nil {
		path, err = exec.LookPath("powershell.exe")
	}
	if err != nil {
		t.Skip("PowerShell is not installed")
	}
	script, err := filepath.Abs("../../frontend/src/features/terminal/shell/integration-powershell.ps1")
	if err != nil {
		t.Fatal(err)
	}
	directory := t.TempDir()
	quote := func(value string) string { return "'" + strings.ReplaceAll(value, "'", "''") + "'" }
	token := strings.Repeat("a", 64)
	console, err := pty.New()
	if err != nil {
		t.Fatal(err)
	}
	if err := console.Resize(100, 30); err != nil {
		console.Close()
		t.Fatal(err)
	}
	command := console.Command(path, "-NoLogo", "-NoProfile", "-NoExit", "-Command",
		"Import-Module PSReadLine -ErrorAction Stop; . "+quote(script)+" -Token "+quote(token)+" -HostName localhost")
	command.Dir = directory
	if err := command.Start(); err != nil {
		console.Close()
		t.Fatal(err)
	}
	var mu sync.Mutex
	var output []byte
	inputError := make(chan error, 1)
	readDone := make(chan struct{})
	go func() {
		defer close(readDone)
		buffer := make([]byte, 4096)
		query := []byte("\x1b[6n")
		var tail []byte
		for {
			n, err := console.Read(buffer)
			if n > 0 {
				// ConPTY can split a cursor query across reads or coalesce several.
				tail = append(tail, buffer[:n]...)
				for range bytes.Count(tail, query) {
					if _, writeErr := console.Write([]byte("\x1b[1;1R")); writeErr != nil {
						inputError <- writeErr
						return
					}
				}
				tail = append(tail[:0], tail[max(0, len(tail)-len(query)+1):]...)
				mu.Lock()
				output = append(output, buffer[:n]...)
				if len(output) > 128*1024 {
					output = output[len(output)-128*1024:]
				}
				mu.Unlock()
			}
			if err != nil {
				return
			}
		}
	}()
	done := make(chan error, 1)
	go func() { done <- command.Wait() }()
	defer func() {
		command.Process.Kill()
		console.Close()
		<-readDone
	}()
	waitFor := func(want string) {
		t.Helper()
		deadline := time.NewTimer(10 * time.Second)
		defer deadline.Stop()
		tick := time.NewTicker(10 * time.Millisecond)
		defer tick.Stop()
		for {
			mu.Lock()
			_, rest, found := bytes.Cut(output, []byte(want))
			if found {
				output = rest
			}
			mu.Unlock()
			if found {
				return
			}
			select {
			case <-tick.C:
			case err := <-inputError:
				t.Fatalf("responding to cursor query: %v", err)
			case err := <-done:
				t.Fatalf("PowerShell exited before protocol marker: %v", err)
			case <-deadline.C:
				t.Fatalf("PowerShell did not report %q", want)
			}
		}
	}
	prompt := "\x1b]777;termquay;" + token + ";P;powershell"
	waitFor(prompt)
	child := filepath.Join(directory, "中文 #%'folder")
	if err := os.Mkdir(child, 0700); err != nil {
		t.Fatal(err)
	}
	if _, err := console.Write([]byte("Set-Location -LiteralPath " + quote(child) + "\r")); err != nil {
		t.Fatal(err)
	}
	waitFor("\x1b]7;file://localhost/")
	waitFor("%E4%B8%AD%E6%96%87%20%23%25")
	// Directory reports and command records precede the next interactive prompt.
	for _, text := range []string{"Write-Output 'termquay-pty-verified'", "Get-Item -LiteralPath 'termquay-missing' -ErrorAction Ignore"} {
		waitFor(prompt)
		if _, err := console.Write([]byte(text + "\r")); err != nil {
			t.Fatal(err)
		}
		waitFor(";R;" + hex.EncodeToString([]byte(text)))
		if strings.HasPrefix(text, "Write-Output") {
			waitFor("\x1b]133;D;0")
		} else {
			waitFor("\x1b]133;D;1")
		}
	}
}

type consoleKeyRecord struct {
	Down   int32
	Repeat uint16
	Key    uint16
	Scan   uint16
	Char   uint16
	State  uint32
}

func TestLocalTerminalConsoleInputHelper(t *testing.T) {
	directory := os.Getenv("TERMQUAY_CONSOLE_INPUT_HELPER")
	if directory == "" {
		t.Skip("ConPTY subprocess helper")
	}
	handle, err := windows.GetStdHandle(windows.STD_INPUT_HANDLE)
	if err != nil {
		t.Fatal(err)
	}
	var mode uint32
	if err := windows.GetConsoleMode(handle, &mode); err != nil {
		t.Fatal(err)
	}
	mode &^= windows.ENABLE_ECHO_INPUT | windows.ENABLE_LINE_INPUT | windows.ENABLE_PROCESSED_INPUT | windows.ENABLE_VIRTUAL_TERMINAL_INPUT
	if err := windows.SetConsoleMode(handle, mode); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(directory, "ready"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	readInput := windows.NewLazySystemDLL("kernel32.dll").NewProc("ReadConsoleInputW")
	for {
		var record struct {
			Type    uint16
			Padding uint16
			Key     consoleKeyRecord
		}
		var count uint32
		ok, _, err := readInput.Call(uintptr(handle), uintptr(unsafe.Pointer(&record)), 1, uintptr(unsafe.Pointer(&count)))
		if ok == 0 {
			t.Fatal(err)
		}
		if record.Type != 1 || record.Key.Down == 0 || record.Key.Char == 0 {
			continue
		}
		data, err := json.Marshal(record.Key)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(directory, "key.json"), data, 0600); err != nil {
			t.Fatal(err)
		}
		return
	}
}

func TestLocalTerminalWin32KeyRecords(t *testing.T) {
	for _, test := range []struct {
		name  string
		input string
		key   uint16
		char  uint16
		state uint32
	}{
		{"legacy LF becomes Ctrl+Enter", "\n", 13, 10, 8},
		{"Ctrl+J", "\x1b[74;36;10;1;8;1_\x1b[74;36;10;0;8;1_", 74, 10, 8},
		{"Shift+Enter", "\x1b[13;28;13;1;16;1_\x1b[13;28;13;0;16;1_", 13, 13, 16},
		{"Alt+Enter", "\x1b[13;28;13;1;2;1_\x1b[13;28;13;0;2;1_", 13, 13, 2},
		{"left double quote", "\x1b[0;0;8220;1;0;1_\x1b[0;0;8220;0;0;1_", 0, '“', 0},
		{"right double quote", "\x1b[0;0;8221;1;0;1_\x1b[0;0;8221;0;0;1_", 0, '”', 0},
		{"left single quote", "\x1b[0;0;8216;1;0;1_\x1b[0;0;8216;0;0;1_", 0, '‘', 0},
		{"right single quote", "\x1b[0;0;8217;1;0;1_\x1b[0;0;8217;0;0;1_", 0, '’', 0},
	} {
		t.Run(test.name, func(t *testing.T) {
			directory := t.TempDir()
			executable, err := os.Executable()
			if err != nil {
				t.Fatal(err)
			}
			console, err := pty.New()
			if err != nil {
				t.Fatal(err)
			}
			command := console.Command(executable, "-test.run=^TestLocalTerminalConsoleInputHelper$")
			command.Env = append(os.Environ(), "TERMQUAY_CONSOLE_INPUT_HELPER="+directory)
			if err := command.Start(); err != nil {
				console.Close()
				t.Fatal(err)
			}
			readDone := make(chan struct{})
			go func() {
				io.Copy(io.Discard, console)
				close(readDone)
			}()
			done := make(chan error, 1)
			go func() { done <- command.Wait() }()
			defer func() {
				command.Process.Kill()
				// Older Windows versions need the output reader alive during ClosePseudoConsole.
				console.Close()
				<-readDone
			}()
			deadline := time.NewTimer(5 * time.Second)
			defer deadline.Stop()
			tick := time.NewTicker(10 * time.Millisecond)
			defer tick.Stop()
		ready:
			for {
				select {
				case <-tick.C:
					if _, err := os.Stat(filepath.Join(directory, "ready")); err == nil {
						break ready
					}
				case err := <-done:
					t.Fatalf("console helper exited before readiness: %v", err)
				case <-deadline.C:
					t.Fatal("console helper did not become ready")
				}
			}
			if _, err := console.Write([]byte(test.input)); err != nil {
				t.Fatal(err)
			}
			select {
			case err := <-done:
				if err != nil {
					t.Fatal(err)
				}
			case <-deadline.C:
				t.Fatal("console helper did not receive the key")
			}
			data, err := os.ReadFile(filepath.Join(directory, "key.json"))
			if err != nil {
				t.Fatal(err)
			}
			var key consoleKeyRecord
			if err := json.Unmarshal(data, &key); err != nil {
				t.Fatal(err)
			}
			if key.Key != test.key || key.Char != test.char || key.State != test.state {
				t.Fatalf("unexpected console key: %+v", key)
			}
		})
	}
}
