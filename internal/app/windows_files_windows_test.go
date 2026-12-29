package app

import (
	"bytes"
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	gossh "golang.org/x/crypto/ssh"
	"golang.org/x/sys/windows"
)

func windowsTestSSH(t *testing.T) *AppService {
	t.Helper()
	binary := filepath.Join(os.Getenv("SystemRoot"), "System32", "OpenSSH", "sftp-server.exe")
	if _, err := os.Stat(binary); os.IsNotExist(err) {
		t.Skip("Windows OpenSSH SFTP server not installed")
	}
	a, _ := testSSHSubsystem(t, func(channel gossh.Channel) {
		proc := exec.CommandContext(t.Context(), binary)
		proc.Stdin = channel
		proc.Stdout = channel
		proc.Stderr = channel.Stderr()
		if err := proc.Run(); err != nil && t.Context().Err() == nil {
			t.Error(err)
		}
	}, func(command, script string) (string, string, uint32) {
		if command == "uname -s" {
			return "", "", 1
		}
		if !strings.HasPrefix(command, "powershell.exe ") {
			return "", "unexpected interpreter", 1
		}
		ctx, cancel := context.WithTimeout(t.Context(), 25*time.Second)
		defer cancel()
		proc := exec.CommandContext(ctx, "cmd.exe", append([]string{"/d", "/c"}, strings.Fields(command)...)...)
		proc.Stdin = strings.NewReader(script)
		var out, stderr bytes.Buffer
		proc.Stdout = &out
		proc.Stderr = &stderr
		if err := proc.Run(); err != nil {
			return out.String(), stderr.String() + err.Error(), 1
		}
		return out.String(), stderr.String(), 0
	})
	return a
}

func TestWindowsSFTPUpload(t *testing.T) {
	a := windowsTestSSH(t)
	dir := t.TempDir()
	local := filepath.Join(dir, "local.txt")
	name := filepath.Join(dir, "上传.txt")
	for _, content := range []string{"first", "second"} {
		if err := os.WriteFile(local, []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
		_, upload, err := a.uploadOperation("workspace", local, "/"+filepath.ToSlash(name), true)
		if err != nil {
			t.Fatal(err)
		}
		if err = upload(t.Context(), func(int64, int64) {}); err != nil {
			t.Fatal(err)
		}
		if data, err := os.ReadFile(name); err != nil || string(data) != content {
			t.Fatalf("%q %v", data, err)
		}
	}
	if entries, err := os.ReadDir(dir); err != nil || len(entries) != 2 {
		t.Fatal(entries, err)
	}
}

func TestWindowsSFTPEdit(t *testing.T) {
	a := windowsTestSSH(t)
	ctx := t.Context()
	dir := t.TempDir()
	name := filepath.Join(dir, "测试 空格's [1].json")
	remote := "/" + filepath.ToSlash(name)
	if err := os.WriteFile(name, []byte("\xef\xbb\xbf{\r\n  \"name\": \"original\"\r\n}\r\n"), 0600); err != nil {
		t.Fatal(err)
	}
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		t.Fatal(err)
	}
	if err = windows.SetNamedSecurityInfo(name, windows.SE_FILE_OBJECT, windows.OWNER_SECURITY_INFORMATION, user.User.Sid, nil, nil, nil); err != nil {
		t.Fatal(err)
	}
	doc, err := a.ReadRemoteFile(ctx, "workspace", remote)
	if err != nil {
		t.Fatal(err)
	}
	old := doc
	doc.Content = "{}\n"
	doc, err = a.SaveRemoteFile(ctx, "workspace", doc)
	if err != nil {
		t.Fatal(err)
	}
	security, err := windows.GetNamedSecurityInfo(name, windows.SE_FILE_OBJECT, windows.OWNER_SECURITY_INFORMATION)
	if err != nil {
		t.Fatal(err)
	}
	owner, _, err := security.Owner()
	if err != nil || !owner.Equals(user.User.Sid) {
		t.Fatal("file owner changed", err)
	}
	if data, err := os.ReadFile(name); err != nil || string(data) != "\xef\xbb\xbf{}\r\n" {
		t.Fatalf("%q %v", data, err)
	}
	if _, err = a.SaveRemoteFile(ctx, "workspace", old); err == nil {
		t.Fatal("stale edit accepted")
	}
	doc.Content = "1"
	if _, err = a.SaveRemoteFileDirect(ctx, "workspace", doc); err != nil {
		t.Fatal(err)
	}
	if data, err := os.ReadFile(name); err != nil || string(data) != "\xef\xbb\xbf1" {
		t.Fatalf("%q %v", data, err)
	}
	if entries, err := os.ReadDir(dir); err != nil || len(entries) != 1 {
		t.Fatal(entries, err)
	}
}
