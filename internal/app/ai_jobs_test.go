package app

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func waitJob(t *testing.T, a *AppService, state string) AIJob {
	t.Helper()
	deadline := time.Now().Add(20 * time.Second)
	for time.Now().Before(deadline) {
		jobs, err := a.ListAIJobs()
		if err != nil || len(jobs) != 1 {
			t.Fatal(err, len(jobs))
		}
		a.aiMu.Lock()
		active := a.aiJob != nil
		a.aiMu.Unlock()
		if !active {
			if jobs[0].State != state {
				t.Fatal(jobs[0])
			}
			return jobs[0]
		}
		time.Sleep(25 * time.Millisecond)
	}
	t.Fatal("job did not settle")
	return AIJob{}
}

func TestAIJobCancellationAndWorkspaceExclusion(t *testing.T) {
	a, _ := aiTestSSH(t)
	started := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.Copy(io.Discard, r.Body); err != nil {
			t.Error(err)
			return
		}
		close(started)
		<-r.Context().Done()
	}))
	defer server.Close()
	aiTestConfigure(t, a, server.URL, true)
	c, err := a.CreateAIConversation(t.Context(), "workspace")
	if err != nil {
		t.Fatal(err)
	}
	job, err := a.StartAIJob("", "inspect", "", []string{"workspace"}, false)
	if err != nil {
		t.Fatal(err)
	}
	defer a.StopAIJob(job.ID)
	select {
	case <-started:
	case <-time.After(10 * time.Second):
		t.Fatal("model not reached")
	}
	if _, err := a.StartAIRun(t.Context(), AIStartRequest{Workspace: "workspace", ConversationID: c.ID, Text: "other"}); err != errJobBusy {
		t.Fatal("allowed conflicting interactive run", err)
	}
	if err := a.StopAIJob(job.ID); err != nil {
		t.Fatal(err)
	}
	interrupted := waitJob(t, a, "interrupted")
	if interrupted.Steps[0].State == "complete" {
		t.Fatal("cancellation marked successful")
	}
	// Simulate an interrupted host process with a committed in-flight checkpoint.
	interrupted.State = "running"
	interrupted.Steps[0].State = "running"
	if err := a.checkpointJob(interrupted); err != nil {
		t.Fatal(err)
	}
	snapshot := waitJob(t, a, "interrupted")
	if snapshot.Steps[0].State != "interrupted" {
		t.Fatal("stale child shown as running")
	}
}

func TestAIJobReadOnlyChildrenRecoveryAndComparison(t *testing.T) {
	a, commands := aiTestSSH(t)
	b, otherCommands := aiTestSSH(t)
	other := b.workspaces["workspace"]
	other.target = "second"
	other.identity = "verified"
	other.connectionID = "other"
	a.workspaces["second"] = other
	defer delete(a.workspaces, "second")
	var first, second, comparisons atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		data, err := io.ReadAll(r.Body)
		if err != nil {
			t.Error(err)
			return
		}
		body := string(data)
		if strings.Contains(body, `"name":"exec"`) || strings.Contains(body, `"name":"mcp_call"`) {
			t.Error("unsafe tool in read-only job")
		}
		if strings.Contains(body, "Compare the independent") {
			if !strings.Contains(body, "second") || !strings.Contains(body, "synthetic-user") || strings.Contains(body, `"tools":`) || strings.Contains(body, "verified") || strings.Contains(body, "conversation_id") {
				t.Error("bad comparison context")
			}
			comparisons.Add(1)
		} else if strings.Contains(body, "workspace second)") {
			if second.Add(1) == 1 {
				http.Error(w, "test failure", 503)
				return
			}
		} else {
			first.Add(1)
		}
		aiTestReply(w)
	}))
	defer server.Close()
	aiTestConfigure(t, a, server.URL, false)
	job, err := a.StartAIJob("", "compare", "", []string{"workspace", "second"}, false)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = a.StartAIJob("", "other", "", []string{"second"}, false); err == nil {
		t.Fatal("started competing job")
	}
	failed := waitJob(t, a, "failed")
	if failed.Steps[0].State != "complete" || failed.Steps[1].State != "failed" {
		t.Fatal(failed)
	}
	if _, err = a.StartAIJob(job.ID, "", "", nil, true); err == nil {
		t.Fatal("compared missing evidence")
	}
	other.identity = "changed"
	if _, err = a.StartAIJob(job.ID, "", "", []string{"second"}, false); err == nil {
		t.Fatal("accepted changed identity")
	}
	other.identity = "verified"
	if _, err = a.StartAIJob(job.ID, "", "", []string{"second"}, false); err != nil {
		t.Fatal(err)
	}
	waitJob(t, a, "review")
	if comparisons.Load() != 0 || first.Load() != 1 || second.Load() != 2 {
		t.Fatal("unexpected replay or early synthesis")
	}
	if _, err = a.StartAIJob(job.ID, "", "", nil, true); err != nil {
		t.Fatal(err)
	}
	complete := waitJob(t, a, "complete")
	if complete.Report != "完成" || comparisons.Load() != 1 || len(commands) != 0 || len(otherCommands) != 0 {
		t.Fatal(complete)
	}
	if err = a.DeleteAIJob(job.ID); err != nil {
		t.Fatal(err)
	}
	if jobs, err := a.ListAIJobs(); err != nil || len(jobs) != 0 {
		t.Fatal(err, jobs)
	}
}
