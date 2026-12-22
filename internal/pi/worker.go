// Package pi runs the bundled Pi agent with no access to ambient configuration.
package pi

import (
	"bufio"
	"compress/gzip"
	"context"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync"
	"time"
)

//go:embed all:dist
var assets embed.FS

func Skills() ([]byte, error) {
	return assets.ReadFile("dist/skills.json")
}

type Event struct {
	// Kind selects an operation in the host state machine.
	Kind string `json:"kind"`
	// ID refers to an already persisted tool call.
	ID string `json:"id"`
	// Loaded carries the Pi search extension's proposed selections.
	Loaded []string `json:"loaded,omitempty"`
}

func unpack(dir string) (string, error) {
	data, err := binaries.Open("runtime/" + runtime.GOARCH + "/" + runtime.GOOS + ".gz")
	if err != nil {
		return "", fmt.Errorf("Pi runtime unavailable (run pnpm --dir frontend build:agent): %w", err)
	}
	defer data.Close()
	reader, err := gzip.NewReader(data)
	if err != nil {
		return "", err
	}
	defer reader.Close()
	name := filepath.Join(dir, "node")
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	file, err := os.OpenFile(name, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0700)
	if err != nil {
		return "", err
	}
	_, err = io.Copy(file, reader)
	if err = errors.Join(err, file.Close()); err != nil {
		return "", err
	}
	script, err := assets.ReadFile("dist/agent.mjs")
	if err != nil {
		return "", err
	}
	return name, os.WriteFile(filepath.Join(dir, "agent.mjs"), script, 0600)
}

// Runtime shares only immutable worker binaries for the lifetime of the host.
type Runtime struct {
	mu     sync.Mutex
	binary string
}

func (r *Runtime) executable() (string, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.binary != "" {
		return r.binary, nil
	}
	dir, err := os.MkdirTemp("", "termquay-pi-")
	if err != nil {
		return "", err
	}
	binary, err := unpack(dir)
	if err != nil {
		return "", errors.Join(err, os.RemoveAll(dir))
	}
	r.binary = binary
	return binary, nil
}

// Close releases the private directory after all turns have stopped.
func (r *Runtime) Close() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.binary == "" {
		return nil
	}
	err := os.RemoveAll(filepath.Dir(r.binary))
	if err == nil {
		r.binary = ""
	}
	return err
}

// Run gives each concurrent turn its own process. Killing a turn cannot interrupt
// an unrelated workspace. No executable is reused from a previous app launch.
func (r *Runtime) Run(ctx context.Context, handle func(Event) (any, error)) (err error) {
	if err := ctx.Err(); err != nil {
		return err
	}
	binary, err := r.executable()
	if err != nil {
		return err
	}
	dir := filepath.Dir(binary)
	child, cancel := context.WithCancel(ctx)
	defer cancel()
	cmd := exec.CommandContext(child, binary, "--permission", "--allow-fs-read="+filepath.Join(dir, "agent.mjs"), "--max-old-space-size=128", "agent.mjs")
	cmd.Dir = dir
	cmd.Env = []string{"NODE_NO_WARNINGS=1"}
	configureProcess(cmd)
	cmd.WaitDelay = time.Second
	in, err := cmd.StdinPipe()
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	defer out.Close()
	if err = cmd.Start(); err != nil {
		return err
	}
	defer func() {
		if err != nil {
			cancel()
		}
		if wait := cmd.Wait(); err == nil && wait != nil {
			err = fmt.Errorf("Pi process: %w", wait)
		}
	}()
	scan := bufio.NewScanner(out)
	scan.Buffer(make([]byte, 4096), 256<<10)
	enc := json.NewEncoder(in)
	for scan.Scan() {
		var event Event
		if err = json.Unmarshal(scan.Bytes(), &event); err != nil {
			return fmt.Errorf("Pi event: %w", err)
		}
		reply, err := handle(event)
		if err != nil {
			return err
		}
		if event.Kind == "done" {
			if err = in.Close(); err != nil {
				return err
			}
			if scan.Scan() {
				return errors.New("unexpected event after Pi completion")
			}
			return scan.Err()
		}
		if err = enc.Encode(reply); err != nil {
			return err
		}
	}
	return errors.Join(errors.New("Pi process stopped before completion"), ctx.Err(), scan.Err())
}
