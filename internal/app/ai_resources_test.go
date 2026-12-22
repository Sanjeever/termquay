package app

import (
	"strings"
	"testing"
)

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
