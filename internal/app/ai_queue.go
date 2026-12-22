package app

import (
	"github.com/Sanjeever/termquay/internal/ai"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	"strings"
)

func (run *aiRun) allows(name string) bool {
	switch run.view.Mode {
	case "agent":
		return true
	case "investigate":
		switch name {
		case "load_skill", "tool_search":
			return true
		case "resource_snapshot", "process_list", "process_inspect", "container_stats", "log_search":
			return true
		case "file_read", "file_list", "service_list", "service_inspect", "service_logs", "port_list", "container_list", "container_inspect", "container_logs":
			return true
		}
	}
	return false
}

func (a *AppService) QueueAIMessage(workspace, runID, kind, text string) error {
	if (kind != "steer" && kind != "follow_up") || len(text) > ai.MaxInputBytes || strings.TrimSpace(text) == "" || strings.ContainsRune(text, 0) {
		return appmessage.New("backend:aIInputOrReferencesExceedTheLimit", "AI 输入或引用超过限制")
	}
	a.aiMu.Lock()
	defer a.aiMu.Unlock()
	run := a.aiRuns[workspace]
	if run == nil || run.view.ID != runID {
		return appmessage.New("backend:aITurnNoLongerValid", "AI 轮次已失效")
	}
	if _, err := a.aiOwner(workspace, run.owner); err != nil {
		return err
	}
	run.mu.Lock()
	defer run.mu.Unlock()
	if run.sealed || run.ctx.Err() != nil || run.view.Queued >= 8 {
		return appmessage.New("backend:agentQueueUnavailable", "任务已结束或队列已满，消息未发送")
	}
	run.queues[kind] = append(run.queues[kind], text)
	run.view.Queued++
	run.view.Revision++
	return nil
}

func (run *aiRun) dequeue(kind string, ending bool) string {
	run.mu.Lock()
	defer run.mu.Unlock()
	if ending || run.ctx.Err() != nil {
		run.sealed = true
		return ""
	}
	// A steer can arrive between Pi's last steering poll and its follow-up poll.
	if kind == "follow_up" && len(run.queues["steer"]) > 0 {
		kind = "steer"
	}
	if len(run.queues[kind]) == 0 {
		if kind == "follow_up" {
			run.sealed = true
		}
		return ""
	}
	text := run.queues[kind][0]
	run.queues[kind] = run.queues[kind][1:]
	run.view.Queued--
	run.view.Revision++
	return text
}
