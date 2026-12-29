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
		env := t.Environment(ctx)
		if ctx.Err() != nil {
			return
		}
		emit := func(event MonitorEvent) { application.Get().Event.Emit("monitor:sample", event) }
		if env.OS == "windows" && env.Shell == "powershell" {
			pollMonitor(ctx, id, func(previous *monitor.Sample) (monitor.Sample, error) {
				return a.windowsSample(ctx, id, previous)
			}, emit)
			return
		}
		if env.OS != "linux" {
			err := appmessage.New("backend:monitorUnsupported", "当前远端环境不支持系统监控")
			emit(MonitorEvent{ID: id, Error: err.Error(), ErrorMessage: appmessage.Describe(err)})
			return
		}
		var fileSystems *monitor.FileSystemSample
		pollMonitor(ctx, id, func(previous *monitor.Sample) (monitor.Sample, error) {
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
			if err != nil {
				return monitor.Sample{}, err
			}
			sample, err := monitor.Parse(data, time.Now(), previous)
			sample.FileSystems = fileSystems
			return sample, err
		}, emit)
	}()
	return nil
}

// A failed sample leaves a gap. The next scheduled reading starts a new baseline.
func pollMonitor(ctx context.Context, id string, collect func(*monitor.Sample) (monitor.Sample, error), emit func(MonitorEvent)) {
	var previous *monitor.Sample
	for ctx.Err() == nil {
		sample, err := collect(previous)
		if ctx.Err() != nil {
			return
		}
		event := MonitorEvent{ID: id}
		if err != nil {
			event.Error = err.Error()
			event.ErrorMessage = appmessage.Describe(err)
			previous = nil
		} else {
			event.Sample = &sample
			previous = &sample
		}
		emit(event)
		select {
		case <-ctx.Done():
			return
		case <-time.After(3 * time.Second):
		}
	}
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
