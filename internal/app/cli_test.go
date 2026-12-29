package app

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/Sanjeever/termquay/internal/localapi"
	"github.com/Sanjeever/termquay/internal/store"
)

func TestCLIWindowsInterpreter(t *testing.T) {
	a, _ := aiTestSSH(t, func(command, script string) (string, string, uint32) {
		if command == "uname -s" {
			return "", "", 1
		}
		if !strings.HasPrefix(command, "powershell.exe ") {
			t.Error("unexpected interpreter", command)
			return "", "", 1
		}
		if strings.Contains(script, "@{os='windows'") {
			return `{"os":"windows","shell":"powershell","services":true}`, "", 0
		}
		if script == "Get-Date" {
			return "ok", "", 0
		}
		if strings.Contains(script, "Win32_Service") {
			return `{"items":[],"truncated":false}`, "", 0
		}
		t.Error("unexpected script")
		return "", "", 1
	})
	if err := a.SaveCLIAccess(true); err != nil {
		t.Fatal(err)
	}
	req := localapi.Request{Operation: "exec", Workspace: "workspace", Script: "Get-Date", TimeoutSeconds: 5}
	if response := a.handleCLI(t.Context(), req); response.Error == nil || response.Error.Code != "unsupported_shell" {
		t.Fatal(response)
	}
	req.Shell = "powershell"
	if response := a.handleCLI(t.Context(), req); response.Error != nil || !strings.Contains(string(response.Data), `"stdout":"ok"`) {
		t.Fatal(response)
	}
	if response := a.handleCLI(t.Context(), localapi.Request{Operation: "service.list", Workspace: "workspace"}); response.Error != nil || !strings.Contains(string(response.Data), `"items":[]`) {
		t.Fatal(response)
	}
}

func TestCLIAuthorizationAndProjection(t *testing.T) {
	a := NewAppService(BuildInfo{Version: "1.3.0"}, nil)
	if err := a.UseSessionStorage(); err != nil {
		t.Fatal(err)
	}
	defer a.ServiceShutdown()
	r := localapi.Request{Operation: "connection.list"}
	if response := a.handleCLI(context.Background(), r); response.Error == nil || response.Error.Code != "disabled" {
		t.Fatalf("默认未拒绝：%+v", response)
	}
	if err := a.SaveCLIAccess(true); err != nil {
		t.Fatal(err)
	}
	if err := a.store.Replace(store.Data{Groups: []store.Group{}, Connections: []store.Connection{{ID: "one", Name: "主机", Protocol: "ssh", Host: "example.invalid", Port: 22, Username: "user", IdentityAgent: "private-agent-path", CredentialID: "secret-id"}}, Credentials: []store.Credential{{ID: "secret-id", Kind: "password", Secret: "test-secret"}}}); err != nil {
		t.Fatal(err)
	}
	response := a.handleCLI(context.Background(), r)
	if response.Error != nil {
		t.Fatal(response.Error)
	}
	for _, secret := range []string{"private-agent-path", "secret-id", "test-secret", "credential", "identity_agent"} {
		if strings.Contains(string(response.Data), secret) {
			t.Fatalf("泄露字段：%s", secret)
		}
	}
	var list []localapi.Connection
	if err := json.Unmarshal(response.Data, &list); err != nil || len(list) != 1 {
		t.Fatalf("%s %v", response.Data, err)
	}
	r.ProtocolFilter = "rdp"
	if string(a.handleCLI(context.Background(), r).Data) != "[]" {
		t.Fatal("协议筛选失效")
	}
	a.appLocked.Store(true)
	if response := a.handleCLI(context.Background(), r); response.Error == nil || response.Error.Code != "locked" {
		t.Fatal("锁定未拒绝")
	}
	if response := a.handleCLI(context.Background(), localapi.Request{Operation: "status"}); response.Error != nil || !strings.Contains(string(response.Data), `"locked":true`) {
		t.Fatal("锁定状态不可读")
	}
}
