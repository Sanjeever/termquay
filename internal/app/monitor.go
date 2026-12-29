package app

import (
	"context"

	"time"

	appmessage "github.com/Sanjeever/termquay/internal/message"
	"github.com/Sanjeever/termquay/internal/monitor"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type MonitorEvent struct {
	ID           string                 `json:"id"`
	Sample       *monitor.Sample        `json:"sample"`
	Error        string                 `json:"error"`
	ErrorMessage *appmessage.Descriptor `json:"error_message,omitempty"`
}

func init() { application.RegisterEvent[MonitorEvent]("monitor:sample") }

func (a *AppService) SubscribeMonitor(id string) error {
	a.mu.Lock()
	p := a.workspaces[id]
	if p == nil {
		a.mu.Unlock()
		return appmessage.New("backend:sSHWorkspaceClosed", "SSH 工作区已关闭")
	}
	t := p.terminal
	if a.monitors[id] != nil {
		a.mu.Unlock()
		return nil
	}
	ctx, cancel := context.WithCancel(p.ctx)
	a.monitors[id] = cancel
	a.mu.Unlock()
	go func() {
		var previous *monitor.Sample
		env := t.Environment(ctx)
		if env.OS != "linux" {
			err := appmessage.New("backend:monitorUnsupported", "当前远端环境不支持系统监控")
			if env.OS == "windows" && env.Shell == "powershell" {
				err = t.WatchPowerShell(ctx, monitor.WindowsScript, func(data []byte) error {
					sample, parseErr := monitor.ParseWindows(data, time.Now(), previous)
					if parseErr != nil {
						return parseErr
					}
					if ctx.Err() != nil {
						return ctx.Err()
					}
					application.Get().Event.Emit("monitor:sample", MonitorEvent{ID: id, Sample: &sample})
					previous = &sample
					return nil
				})
			}
			if ctx.Err() == nil && err != nil {
				application.Get().Event.Emit("monitor:sample", MonitorEvent{ID: id, Error: err.Error(), ErrorMessage: appmessage.Describe(err)})
			}
			return
		}
		var fileSystems *monitor.FileSystemSample
		for {
			select {
			case <-ctx.Done():
				return
			default:
			}
			if fileSystems == nil || time.Since(fileSystems.Time) >= 30*time.Second {
				request, stop := context.WithTimeout(ctx, 5*time.Second)
				data, err := t.Exec(request, monitor.FileSystemScript, 256<<10)
				stop()
				fileSystems = &monitor.FileSystemSample{Time: time.Now(), Items: []monitor.FileSystem{}}
				if err == nil {
					fileSystems.Items, err = monitor.ParseFileSystems(data)
				}
				if err != nil {
					fileSystems.Error = "文件系统容量采集失败（需要 util-linux findmnt）：" + err.Error()
					fileSystems.ErrorMessage = appmessage.Describe(appmessage.Errorf("backend:fileSystemsFailed", "文件系统容量采集失败（需要 util-linux findmnt）：%w", err))
				}
			}
			request, stop := context.WithTimeout(ctx, 10*time.Second)
			data, err := t.Exec(request, monitor.Script, 256<<10)
			stop()
			if ctx.Err() != nil {
				return
			}
			event := MonitorEvent{ID: id}
			if err == nil {
				sample, parseErr := monitor.Parse(data, time.Now(), previous)
				err = parseErr
				if err == nil {
					sample.FileSystems = fileSystems
					event.Sample = &sample
					previous = &sample
				}
			}
			if err != nil {
				event.Error = err.Error()
				event.ErrorMessage = appmessage.Describe(err)
				previous = nil
			}
			application.Get().Event.Emit("monitor:sample", event)
			timer := time.NewTimer(3 * time.Second)
			select {
			case <-ctx.Done():
				timer.Stop()
				return
			case <-timer.C:
			}
		}
	}()
	return nil
}

func (a *AppService) UnsubscribeMonitor(id string) {
	a.mu.Lock()
	cancel := a.monitors[id]
	delete(a.monitors, id)
	a.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}
