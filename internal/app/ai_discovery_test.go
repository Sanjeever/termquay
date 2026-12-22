package app

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
)

func TestAIToolSearchActivation(t *testing.T) {
	a, commands := aiTestSSH(t)
	var requests atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Tools    []struct{ Function struct{ Name string } }
			Messages []struct {
				Role    string
				Content string
			}
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Error(err)
			return
		}
		names := map[string]bool{}
		for _, tool := range req.Tools {
			names[tool.Function.Name] = true
		}
		if names["exec"] || names["mcp_call"] || !names["tool_search"] {
			t.Error("bad discovery scope")
		}
		switch requests.Add(1) {
		case 1:
			if names["log_search"] {
				t.Error("deferred tool was active before search")
			}
			calls := []any{
				map[string]any{"index": 0, "id": "search", "function": map[string]string{"name": "tool_search", "arguments": `{"query":"log_search","limit":1}`}},
				map[string]any{"index": 1, "id": "early", "function": map[string]string{"name": "log_search", "arguments": `{"path":"/test"}`}},
			}
			aiTestEvents(w, map[string]any{"choices": []any{map[string]any{"delta": map[string]any{"tool_calls": calls}, "finish_reason": "tool_calls"}}})
		default:
			if !names["log_search"] {
				t.Error("Pi did not activate the requested tool")
			}
			var result AIToolResult
			if len(req.Messages) == 0 || json.Unmarshal([]byte(req.Messages[len(req.Messages)-1].Content), &result) != nil || result.ErrorCode != "tool_not_declared" {
				t.Error("same-batch activation was not rejected")
			}
			aiTestReply(w)
		}
	}))
	defer server.Close()
	aiTestConfigure(t, a, server.URL, false)
	c, err := a.CreateAIConversation(t.Context(), "workspace")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = a.StartAIRun(t.Context(), AIStartRequest{Workspace: "workspace", ConversationID: c.ID, Text: "find log tools", Mode: "investigate"}); err != nil {
		t.Fatal(err)
	}
	view := waitAI(t, a, func(v AIRunView) bool { return v.State == "complete" || v.State == "failed" })
	if view.State != "complete" || requests.Load() != 2 || len(commands) > 0 {
		t.Fatal(view)
	}
}
