package app

import (
	"context"
	"testing"
)

func TestAIActivity(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	a := &AppService{aiRuns: map[string]*aiRun{}}
	for _, state := range []string{"running", "compressing", "awaiting_approval", "complete"} {
		a.aiRuns[state] = &aiRun{ctx: ctx, owner: &workspaceOwner{ctx: ctx}, view: AIRunView{State: state}}
	}
	v := a.GetAIActivity()
	if len(v.Sessions) != 3 || v.Sessions["awaiting_approval"] != "awaiting_approval" || v.Sessions["complete"] != "" {
		t.Fatal(v)
	}
	a.appLocked.Store(true)
	if v = a.GetAIActivity(); len(v.Sessions) != 0 {
		t.Fatal(v)
	}
	a.appLocked.Store(false)
	cancel()
	if len(a.GetAIActivity().Sessions) != 0 {
		t.Fatal("cancelled sessions still visible")
	}
}
