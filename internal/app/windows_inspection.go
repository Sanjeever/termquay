package app

import (
	"context"
	"encoding/json"
	"fmt"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	"github.com/Sanjeever/termquay/internal/monitor"
	terminal "github.com/Sanjeever/termquay/internal/ssh"
	"strconv"
	"strings"
	"time"
)

// WindowsRecord holds a process, service, endpoint or SCM event from a bounded query.
type WindowsRecord struct {
	// Name is the process name or internal service identifier.
	Name string `json:"name,omitempty"`
	// DisplayName is the localized Windows service label.
	DisplayName string `json:"display_name,omitempty"`
	// State is the reported service or socket state.
	State string `json:"state,omitempty"`
	// StartMode is the SCM startup policy.
	StartMode string `json:"start_mode,omitempty"`
	// PID identifies the owning process, including zero for inactive services.
	PID int `json:"pid"`
	// Parent is the parent process ID.
	Parent int `json:"parent,omitempty"`
	// Started is the UTC process creation time.
	Started string `json:"started,omitempty"`
	// CPU is the processor percentage across logical processors.
	CPU *float64 `json:"cpu,omitempty"`
	// RSS is the working set in bytes.
	RSS *uint64 `json:"rss,omitempty"`
	// Path is the visible executable path or service command.
	Path string `json:"path,omitempty"`
	// Account identifies the service account.
	Account string `json:"account,omitempty"`
	// Protocol identifies TCP or UDP.
	Protocol string `json:"protocol,omitempty"`
	// Host is the local bind address.
	Host string `json:"host,omitempty"`
	// Port is the bound port.
	Port int `json:"port,omitempty"`
	// Time is the UTC event time.
	Time string `json:"time,omitempty"`
	// ID is the SCM event identifier.
	ID int `json:"id,omitempty"`
	// Message contains the original event text.
	Message string `json:"message,omitempty"`
}

type WindowsInspection struct {
	// Items contains the selected query's rows.
	Items []WindowsRecord `json:"items"`
	// Truncated indicates a bounded or partial result.
	Truncated bool `json:"truncated"`
}

func (a *AppService) InspectWindows(ctx context.Context, workspace, query, search, unit, order string, pid int) (WindowsInspection, error) {
	var report WindowsInspection
	env, err := a.GetRemoteEnvironment(ctx, workspace)
	if err != nil {
		return report, err
	}
	if env.OS != "windows" || env.Shell != "powershell" {
		return report, appmessage.New("backend:windowsPowerShellRequired", "此操作需要 Windows PowerShell")
	}
	if err = aiToolUnavailable(env, query); err != nil {
		return report, err
	}
	value, err := a.queryWindowsAI(ctx, workspace, query, aiToolArguments{Search: search, Unit: unit, Order: order, PID: pid}, env)
	if err != nil {
		return report, err
	}
	if query == "service_inspect" || query == "process_inspect" {
		value = map[string]any{"items": []any{value}}
	}
	data, err := json.Marshal(value)
	if err != nil {
		return report, err
	}
	if err = json.Unmarshal(data, &report); err != nil {
		return report, err
	}
	if report.Items == nil || len(report.Items) > maxInspectionItems {
		return report, appmessage.New("backend:unknownWindowsQuery", "未知 Windows 查询")
	}
	return report, nil
}

func (a *AppService) ChangeWindowsServiceState(ctx context.Context, workspace, unit, state string, pid int, action string) (terminal.CommandResult, error) {
	env, err := a.GetRemoteEnvironment(ctx, workspace)
	if err != nil {
		return terminal.CommandResult{}, err
	}
	if env.OS != "windows" || !env.Services || env.Shell != "powershell" {
		return terminal.CommandResult{}, appmessage.New("backend:windowsPowerShellRequired", "此操作需要 Windows PowerShell")
	}
	if unit == "" || len(unit) > 256 || strings.ContainsAny(unit, "\x00\r\n") || pid < 0 {
		return terminal.CommandResult{}, appmessage.New("backend:invalidServiceName", "服务名称无效")
	}
	cmd := ""
	switch {
	case action == "start" && state == "Stopped":
		cmd = "Start-Service"
	case action == "stop" && state == "Running":
		cmd = "Stop-Service"
	case action == "restart" && state == "Running":
		cmd = "Restart-Service"
	default:
		return terminal.CommandResult{}, appmessage.New("backend:invalidServiceOperation", "服务操作无效")
	}
	script := `$name=` + powerShellLiteral(unit) + `
$record=Get-CimInstance Win32_Service | Where-Object Name -eq $name
if (!$record -or $record.State -ne ` + powerShellLiteral(state) + ` -or $record.ProcessId -ne ` + strconv.Itoa(pid) + `) {throw 'Service changed. Refresh before continuing.'}
$service=Get-Service | Where-Object Name -eq $name
if (!$service -or $service.Status.ToString() -ne $record.State) {throw 'Service state changed'}
` + cmd + ` -InputObject $service -Confirm:$false -ErrorAction Stop`
	return a.runRemoteScript(ctx, workspace, script, 60, "powershell", "UTF-8")
}

func (a *AppService) windowsSample(ctx context.Context, workspace string, previous *monitor.Sample) (monitor.Sample, error) {
	// End stdin after each request. Win32-OpenSSH may buffer a persistent pipe
	// indefinitely when both endpoints wait for the other side's next line.
	script := monitor.WindowsScript
	if previous != nil && previous.FileSystems != nil && time.Since(previous.FileSystems.Time) < 30*time.Second {
		script = "& {\n" + script + "\n} $false"
	}
	result, err := a.runRemoteScript(ctx, workspace, script, 20, "powershell", "UTF-8")
	if err != nil {
		return monitor.Sample{}, err
	}
	if result.Error != "" || result.ExitCode != 0 || result.Truncated {
		return monitor.Sample{}, fmt.Errorf("Windows sample (exit %d, truncated %t): %s %s", result.ExitCode, result.Truncated, result.Error, result.Stderr)
	}
	return monitor.ParseWindows([]byte(result.Stdout), time.Now(), previous)
}

func (a *AppService) windowsResources(ctx context.Context, workspace string) (monitor.Sample, error) {
	previous, err := a.windowsSample(ctx, workspace, nil)
	if err != nil {
		return monitor.Sample{}, err
	}
	select {
	case <-ctx.Done():
		return monitor.Sample{}, ctx.Err()
	case <-time.After(500 * time.Millisecond):
	}
	return a.windowsSample(ctx, workspace, &previous)
}
