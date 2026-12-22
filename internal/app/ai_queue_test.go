package app

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestAIQueueModes(t *testing.T) {
	a, executed := aiTestSSH(t)
	var requests atomic.Int32
	ready := make(chan struct{})
	release := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, err := io.ReadAll(r.Body)
		if err != nil {
			t.Error(err)
			return
		}
		var body struct {
			Tools []struct{ Function struct{ Name string } }
		}
		if err := json.Unmarshal(b, &body); err != nil {
			t.Error(err)
		}
		for _, tool := range body.Tools {
			if tool.Function.Name == "exec" {
				t.Error("investigation exposed exec")
			}
		}
		switch requests.Add(1) {
		case 1:
			close(ready)
			select {
			case <-release:
			case <-r.Context().Done():
				return
			}
			aiTestCall(w, "blocked", "must-not-run")
			return
		case 2:
			if !strings.Contains(string(b), "urgent") || strings.Contains(string(b), "later") {
				t.Error("wrong steering boundary")
			}
		case 3:
			if !strings.Contains(string(b), "later") {
				t.Error("lost follow-up")
			}
		}
		aiTestReply(w)
	}))
	defer server.Close()
	aiTestConfigure(t, a, server.URL, false)
	c, err := a.CreateAIConversation(t.Context(), "workspace")
	if err != nil {
		t.Fatal(err)
	}
	v, err := a.StartAIRun(t.Context(), AIStartRequest{Workspace: "workspace", ConversationID: c.ID, Text: "inspect", Mode: "investigate"})
	if err != nil {
		t.Fatal(err)
	}
	defer a.StopAIRun("workspace", v.ID)
	select {
	case <-ready:
	case <-time.After(7 * time.Second):
		t.Fatal("no request")
	}
	if err = a.QueueAIMessage("workspace", v.ID, "follow_up", "later"); err != nil {
		t.Fatal(err)
	}
	if err = a.QueueAIMessage("workspace", v.ID, "steer", "urgent"); err != nil {
		t.Fatal(err)
	}
	close(release)
	v = waitAI(t, a, func(v AIRunView) bool { return v.State == "complete" || v.State == "failed" })
	if v.State != "complete" || v.Queued != 0 || len(executed) > 0 || requests.Load() != 3 {
		t.Fatal(v, requests.Load())
	}
	if a.QueueAIMessage("workspace", v.ID, "steer", "late") == nil {
		t.Fatal("accepted after completion")
	}
}
