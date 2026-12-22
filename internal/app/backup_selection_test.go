package app

import (
	"strings"
	"testing"
	"time"

	"github.com/Sanjeever/termquay/internal/backup"
	"github.com/Sanjeever/termquay/internal/store"
)

func TestBackupSettingsMigrateAndPause(t *testing.T) {
	fresh := testAppStore(t)
	defaults, err := fresh.GetBackupSettings()
	if err != nil || defaults.Configured || defaults.Selection.Credentials {
		t.Fatal("新备份配置默认状态无效", err)
	}
	for _, selected := range []bool{defaults.Selection.Snippets, defaults.Selection.Settings, defaults.Selection.Tunnels, defaults.Selection.Preferences, defaults.Selection.LogRules} {
		if !selected {
			t.Fatal("新备份配置未默认包含工作配置")
		}
	}
	a := testAppStore(t)
	t.Cleanup(a.stopAutomaticBackup)
	legacy := `{"options":{"url":"https://backup.invalid/dav","username":"test","password":"test-webdav-secret","directory":"termquay/backups"},"password":"test-recovery-secret","selection":{"credentials":true,"snippets":true,"settings":false}}`
	if err := a.store.SetSecretSetting("automatic_backup", legacy); err != nil {
		t.Fatal(err)
	}
	settings, err := a.GetBackupSettings()
	if err != nil || !settings.Configured || !settings.PasswordSaved || !settings.RecoverySaved || !settings.Selection.Credentials {
		t.Fatal("旧备份配置未正确载入", err)
	}
	if settings.Selection.Settings || settings.Selection.Tunnels || settings.Selection.Preferences || settings.Selection.LogRules {
		t.Fatal("新默认值扩大了旧备份范围")
	}
	status, err := a.GetAutomaticBackupStatus()
	if err != nil || !status.Enabled {
		t.Fatal("旧配置迁移后未保留开启状态", err)
	}
	if err := a.DisableAutomaticBackup(); err != nil {
		t.Fatal(err)
	}
	options := backup.WebDAVOptions{URL: settings.URL, Username: settings.Username, Directory: settings.Directory}
	if err := a.SaveBackupSettings(options, "", "迁移后的设备", settings.Selection); err != nil {
		t.Fatal(err)
	}
	config, err := a.savedBackupConfig()
	if err != nil || !config.Paused || config.Options.Password != "test-webdav-secret" || config.Password != "test-recovery-secret" {
		t.Fatal("暂停或留空保存丢失了备份凭据", err)
	}
	settings, err = a.GetBackupSettings()
	if err != nil || settings.DeviceName != "迁移后的设备" {
		t.Fatal("设备名称未保存", err)
	}
	encoded, err := a.store.Setting("automatic_backup")
	if err != nil || strings.Contains(encoded, "test-webdav-secret") || strings.Contains(encoded, "test-recovery-secret") {
		t.Fatal("备份配置没有加密保存", err)
	}
}

func TestRestoreSkipsRetiredSettings(t *testing.T) {
	a := testAppStore(t)
	snap := backup.Snapshot{Version: 9, Data: store.Data{
		Connections: []store.Connection{{ID: "target", Name: "Host", Protocol: "ssh", Host: "host.invalid", Port: 22}},
	}, Settings: map[string]string{"workspace_sets": `{"version":1,"items":[]}`, "command_tasks": "[]", "sync_presets": "[]", "log_view_presets": "[]"}}
	preview, err := a.prepareRestore(snap)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Join(preview.SkippedSettings, ",") != "command_tasks,sync_presets,workspace_sets" || strings.Join(preview.Settings, ",") != "log_view_presets" {
		t.Fatal("unexpected restore options", preview)
	}
	if err := a.ConfirmRestoreWithOptions(preview.ID, []string{"target"}, false, []string{"command_tasks"}); err == nil {
		t.Fatal("accepted retired setting")
	}
	if err := a.ConfirmRestoreWithOptions(preview.ID, []string{"target"}, false, preview.Settings); err != nil {
		t.Fatal(err)
	}
	data, err := a.store.Read()
	if err != nil || len(data.Connections) != 1 || data.Connections[0].Host != "host.invalid" {
		t.Fatal("missing restored connection", err)
	}
}

func TestSelectedRestorePreservesExistingAndChecksSettings(t *testing.T) {
	a := testAppStore(t)
	data := store.Data{Groups: []store.Group{{ID: "group", Name: "测试"}}, Connections: []store.Connection{
		{ID: "jump", Name: "跳板", Protocol: "ssh", Host: "jump.invalid", Port: 22, Username: "test", GroupID: "group"},
		{ID: "target", Name: "目标", Protocol: "ssh", Host: "target.invalid", Port: 22, Username: "test", JumpID: "jump", GroupID: "group"},
	}}
	if err := a.store.Replace(data); err != nil {
		t.Fatal(err)
	}
	selected, err := selectSnapshotData(data, []string{"target"})
	if err != nil || len(selected.Connections) != 2 || len(selected.Groups) != 1 {
		t.Fatal("选择未包含跳板及分组", err)
	}
	snapshot := backup.Snapshot{Version: 5, DeviceID: "test", CreatedAt: time.Now(), Data: data, Settings: map[string]string{"snippets": `[{"id":"snippet","name":"测试","group":"","body":"echo test"}]`}}
	preview, err := a.prepareRestore(snapshot)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := a.SaveSnippet(Snippet{Name: "预览后修改", Body: "echo changed"}); err != nil {
		t.Fatal(err)
	}
	if err := a.ConfirmRestoreSelection(preview.ID, []string{"target"}, false, true); err == nil {
		t.Fatal("恢复接受了过期设置基线")
	}
	preview, err = a.prepareRestore(snapshot)
	if err != nil {
		t.Fatal(err)
	}
	if err := a.ConfirmRestoreSelection(preview.ID, []string{"target"}, false, true); err != nil {
		t.Fatal(err)
	}
	actual, err := a.store.Read()
	if err != nil || len(actual.Connections) != 4 || len(actual.Groups) != 2 {
		t.Fatal("选择性导入覆盖了已有连接", err)
	}
	if err := actual.Validate(); err != nil {
		t.Fatal(err)
	}
	values, err := a.ListSnippets()
	if err != nil || len(values) != 1 || values[0].ID != "snippet" {
		t.Fatal("片段未随事务恢复", err)
	}
}
