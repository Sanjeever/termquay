package app

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Sanjeever/termquay/internal/ai"
)

func TestAIExplicitSkill(t *testing.T) {
	a, _ := aiTestSSH(t)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Messages []ai.Message      `json:"messages"`
			Tools    []json.RawMessage `json:"tools"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil || len(request.Messages) < 2 ||
			!strings.Contains(request.Messages[len(request.Messages)-1].Content, "reviewed reference") || len(request.Tools) != 0 {
			t.Error("the selected skill must be attached without enabling tools", err)
		}
		aiTestReply(w)
	}))
	defer server.Close()
	aiTestConfigure(t, a, server.URL, true)
	l, err := a.GetAILibrary("workspace")
	if err != nil {
		t.Fatal(err)
	}
	l.Items = []AIResource{{Kind: "skill", Name: "review", Description: "Inspect", Content: "reviewed reference"}, {Kind: "prompt", Name: "model", Content: "inspect $ARGUMENTS"}}
	l, err = a.SaveAILibrary("workspace", l)
	if err != nil || l.expand("/prompt:model target") != "inspect target" {
		t.Fatal("namespaced prompt failed", err)
	}
	c, err := a.CreateAIConversation(t.Context(), "workspace")
	if err != nil {
		t.Fatal(err)
	}
	r := AIStartRequest{Workspace: "workspace", ConversationID: c.ID, Mode: "ask", Text: "/skill:model"}
	if _, err = a.StartAIRun(t.Context(), r); err == nil {
		t.Fatal("prompt accepted as a skill")
	}
	r.Text = "/skill:review inspect"
	if err = l.prepare(&r, ai.MaxReferenceBytes); err == nil {
		t.Fatal("skill exceeded the reference budget")
	}
	if _, err = a.StartAIRun(t.Context(), r); err != nil {
		t.Fatal(err)
	}
	v := waitAI(t, a, func(v AIRunView) bool { return v.State == "complete" || v.State == "failed" })
	if v.State != "complete" {
		t.Fatal(v.Error)
	}
	page, err := a.GetAIConversation(t.Context(), "workspace", c.ID, 0, 24)
	if err != nil || len(page.Messages) == 0 || len(page.Messages[0].Message.References) != 1 || page.Messages[0].Message.References[0].Kind != "skill" {
		t.Fatal("skill was not retained in the transcript", err)
	}
}

func TestAILibraryIsolation(t *testing.T) {
	a, _ := aiTestSSH(t)
	aiTestConfigure(t, a, "https://example.invalid", true)
	owner := a.workspaces["workspace"]
	if strings.Contains(aiResourceKey(owner), owner.target) {
		t.Fatal("plaintext target in settings index")
	}
	l, err := a.GetAILibrary("workspace")
	if err != nil || len(l.Items) == 0 || !l.Items[0].Builtin {
		t.Fatal("no Pi skills", err)
	}
	l.Items = []AIResource{{Kind: "note", Name: "database", Content: "reviewed", Description: "data"}, {Kind: "prompt", Name: "check", Content: "inspect $ARGUMENTS"}}
	saved, err := a.SaveAILibrary("workspace", l)
	if err != nil || saved.expand("/check api") != "inspect api" {
		t.Fatal(err)
	}
	if _, err := a.SaveAILibrary("workspace", l); err == nil {
		t.Fatal("stale revision accepted")
	}
	a.workspaces["workspace"].identity = "new-route"
	other, err := a.GetAILibrary("workspace")
	if err != nil || other.expand("/check api") != "/check api" {
		t.Fatal("route leaked", err)
	}
}
