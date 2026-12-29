package app

import (
	"context"
	"io"
	"os"
	"path"
	"strconv"
	"strings"
	"testing"
	"time"

	terminal "github.com/Sanjeever/termquay/internal/ssh"
)

// TestRealWindowsSSH creates its own remote directory under the account's TEMP.
func TestRealWindowsSSH(t *testing.T) {
	keyPath := os.Getenv("TERMQUAY_WINDOWS_TEST_KEY")
	if keyPath == "" {
		t.Skip("No Windows OpenSSH test key configured")
	}
	key, err := os.ReadFile(keyPath)
	if err != nil {
		t.Fatal("Cannot read Windows SSH test key")
	}
	port, err := strconv.Atoi(os.Getenv("TERMQUAY_WINDOWS_TEST_PORT"))
	if err != nil {
		t.Fatal(err)
	}
	request := terminal.Request{Host: os.Getenv("TERMQUAY_WINDOWS_TEST_HOST"), Port: port, Username: os.Getenv("TERMQUAY_WINDOWS_TEST_USER"), Fingerprint: os.Getenv("TERMQUAY_WINDOWS_TEST_FINGERPRINT"), PrivateKey: string(key), AuthMethod: "private_key", Cols: 100, Rows: 30}
	if request.Fingerprint == "" || request.Host == "" || request.Username == "" {
		t.Fatal("Missing Windows SSH target or verified identity")
	}
	a := testAppStore(t)
	id := sg1WorkflowWorkspace(t, a, request)
	ctx, cancel := context.WithTimeout(t.Context(), 90*time.Second)
	defer cancel()
	env, err := a.GetRemoteEnvironment(ctx, id)
	if err != nil || env.OS != "windows" || env.Shell != "powershell" {
		t.Fatal("Windows capability check failed", err)
	}
	term, err := a.terminal(id)
	if err != nil {
		t.Fatal(err)
	}
	t.Log("Windows SSH authenticated", env.DefaultShell, env.Version)
	for _, shell := range []string{"cmd", "powershell", "pwsh"} {
		if shell == "pwsh" && !env.Pwsh {
			continue
		}
		t.Run(shell, func(t *testing.T) {
			pty, err := term.OpenShellPTY(90, 28, shell)
			if err != nil {
				t.Fatal(err)
			}
			defer pty.Close()
			timer := time.AfterFunc(12*time.Second, pty.Close)
			defer timer.Stop()
			if err = pty.Resize(100, 30); err != nil {
				t.Fatal(err)
			}
			command := "'TERMQUAY_'+'READY'\r"
			if shell == "cmd" {
				command = "echo TERMQUAY_%OS%\r"
			}
			if _, err = io.WriteString(pty.Input, command); err != nil {
				t.Fatal(err)
			}
			expected := "TERMQUAY_READY"
			if shell == "cmd" {
				expected = "TERMQUAY_Windows_NT"
			}
			var output strings.Builder
			buf := make([]byte, 4096)
			for output.Len() < 65536 {
				n, readErr := pty.Output.Read(buf)
				output.Write(buf[:n])
				if strings.Contains(output.String(), expected) {
					return
				}
				if readErr != nil {
					break
				}
			}
			t.Fatal("No shell response")
		})
	}
	init := term.RunScript(ctx, `$dir=Join-Path $env:TEMP ('termquay-files-'+[guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($dir)
$dir`, "powershell", "UTF-8")
	dir, err := aiRemotePath(strings.TrimSpace(init.Stdout), "windows")
	if err != nil || init.ExitCode != 0 || !strings.HasPrefix(path.Base(dir), "termquay-files-") {
		t.Fatal("Remote isolation failed", err)
	}
	client, err := term.FileClient(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()
	defer func() {
		if err := client.RemoveDirectory(dir); err != nil {
			t.Error("Temporary directory cleanup", err)
		}
	}()
	file := path.Join(dir, "测试 models.json")
	f, err := client.OpenFile(file, os.O_CREATE|os.O_EXCL|os.O_WRONLY)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if err := client.Remove(file); err != nil {
			t.Error(err)
		}
	}()
	if _, err = io.WriteString(f, "{\r\n}\r\n"); err != nil {
		t.Fatal(err)
	}
	if err = f.Close(); err != nil {
		t.Fatal(err)
	}
	doc, err := a.ReadRemoteFile(ctx, id, file)
	if err != nil {
		t.Fatal(err)
	}
	initial := doc
	doc.Content = "{}\n"
	saved, err := a.SaveRemoteFile(ctx, id, doc)
	if err != nil || saved.LineEnding != "CRLF" {
		t.Fatal("Staged write", err)
	}
	if _, err = a.SaveRemoteFile(ctx, id, initial); err == nil {
		t.Fatal("Conflict not rejected")
	}
	saved.Content = "1"
	final, err := a.SaveRemoteFileDirect(ctx, id, saved)
	if err != nil || final.Content != "1" {
		t.Fatal("Direct write", err)
	}
	t.Log("Windows SFTP staged edit, conflict and direct edit passed")
	sample, err := a.windowsResources(ctx, id)
	if err != nil {
		t.Fatal("Windows monitor", err)
	}
	if sample.CPU == nil || sample.FileSystems == nil || len(sample.FileSystems.Items) == 0 || len(sample.Network) == 0 || len(sample.Disks) == 0 {
		t.Fatal("Incomplete Windows metrics")
	}
	t.Log("Windows SSH delivered CPU, network, disk and capacity samples")
	for _, query := range []string{"process_list", "service_list", "service_inspect", "service_logs", "port_list"} {
		if _, err = a.InspectWindows(ctx, id, query, "", "EventLog", "cpu", 0); err != nil {
			t.Fatal(query, err)
		}
	}
	t.Log("Read-only Windows diagnostics passed")
}
