package pi

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestWorkerToolAndQueue(t *testing.T) {
	// A packaged installation needs no JavaScript interpreter on PATH.
	t.Setenv("PATH", t.TempDir())
	var runtime Runtime
	t.Cleanup(func() {
		if err := runtime.Close(); err != nil {
			t.Error(err)
		}
	})
	for _, phase := range []string{"cold", "warm"} {
		t.Run(phase, func(t *testing.T) { testTurn(t, &runtime) })
	}
	path := runtime.binary
	entries, err := os.ReadDir(filepath.Dir(path))
	if err != nil || len(entries) != 1 || entries[0].Name() != filepath.Base(path) || entries[0].IsDir() {
		t.Fatalf("expected only the standalone worker, got %v: %v", entries, err)
	}
	if err := runtime.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
		t.Fatal("worker was not removed", err)
	}
}

func testTurn(t *testing.T, runtime *Runtime) {
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	var turns, tools int
	var queued bool
	err := runtime.Run(ctx, func(e Event) (any, error) {
		switch e.Kind {
		case "start":
			return map[string]any{"model": "test", "text": "inspect", "tools": []any{map[string]any{"name": "inspect", "description": "inspect", "parameters": map[string]string{"type": "object"}}}}, nil
		case "model":
			turns++
			if turns == 1 {
				return map[string]any{"calls": []any{map[string]string{"id": "one", "name": "inspect", "arguments": "{}"}}}, nil
			}
			return map[string]string{"text": "ok"}, nil
		case "tool":
			if e.ID != "one" {
				t.Fatal(e)
			}
			tools++
			return map[string]string{"text": "result"}, nil
		case "follow_up":
			if !queued {
				queued = true
				return map[string]string{"text": "next"}, nil
			}
		case "steer", "result", "done":
		default:
			return nil, errors.New("unexpected event " + e.Kind)
		}
		return struct{}{}, nil
	})
	if err != nil || turns != 3 || tools != 1 {
		t.Fatalf("turns=%d tools=%d err=%v", turns, tools, err)
	}
}

func TestWorkerCancellation(t *testing.T) {
	var runtime Runtime
	defer runtime.Close()
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	err := runtime.Run(ctx, func(e Event) (any, error) {
		cancel()
		return nil, ctx.Err()
	})
	if !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
}
