package pi

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestWorkerToolAndQueue(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	var turns, tools int
	var queued bool
	err := Run(ctx, func(e Event) (any, error) {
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
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	err := Run(ctx, func(e Event) (any, error) {
		cancel()
		return nil, ctx.Err()
	})
	if !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
}
