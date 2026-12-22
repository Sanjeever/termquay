package sandbox

import (
	"context"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestMain(m *testing.M) {
	if len(os.Args) == 4 && os.Args[1] == "--pi-isolation-probe" {
		path, address := os.Args[2], os.Args[3]
		if _, err := os.ReadFile(path); err == nil {
			fmt.Println("unexpected read")
		}
		if err := os.WriteFile(path, []byte("changed"), 0600); err == nil {
			fmt.Println("unexpected write")
		}
		if c, err := net.DialTimeout("tcp", address, 2*time.Second); err == nil {
			c.Close()
			fmt.Println("unexpected connection")
		}
		if os.Getenv("TERMQUAY_TEST_PARENT") != "" {
			fmt.Println("inherited host environment")
		}
		child := exec.Command(os.Args[0], "--pi-isolation-child")
		if err := child.Start(); err == nil {
			child.Wait()
			fmt.Println("unexpected child process")
		}
		fmt.Println("probe complete")
		return
	}
	if len(os.Args) == 2 && os.Args[1] == "--pi-isolation-child" {
		return
	}
	os.Exit(m.Run())
}

func TestWorkerIsolation(t *testing.T) {
	t.Setenv("TERMQUAY_TEST_PARENT", "parent")
	outside := filepath.Join(t.TempDir(), "outside.txt")
	if err := os.WriteFile(outside, []byte("private"), 0600); err != nil {
		t.Fatal(err)
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	dir, err := os.MkdirTemp(t.TempDir(), "termquay-pi-")
	if err != nil {
		t.Fatal(err)
	}
	if err := Prepare(dir); err != nil {
		t.Fatal(err)
	}
	defer func() {
		if err := Release(dir); err != nil {
			t.Error(err)
		}
	}()
	name, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(name)
	if err != nil {
		t.Fatal(err)
	}
	binary := filepath.Join(dir, "termquay-agent")
	if runtime.GOOS == "windows" {
		binary += ".exe"
	}
	if err := os.WriteFile(binary, data, 0700); err != nil {
		t.Fatal(err)
	}
	in, err := os.Open(os.DevNull)
	if err != nil {
		t.Fatal(err)
	}
	defer in.Close()
	read, write, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	defer read.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	wait, err := Start(ctx, binary, []string{"--pi-isolation-probe", outside, listener.Addr().String()}, in, write)
	write.Close()
	if err != nil {
		t.Fatal(err)
	}
	output, err := io.ReadAll(read)
	if waitErr := wait(); waitErr != nil {
		t.Fatal(waitErr, string(output))
	}
	if err != nil || strings.TrimSpace(string(output)) != "probe complete" {
		t.Fatalf("probe %q: %v", output, err)
	}
}
