package app

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/Sanjeever/termquay/internal/ai"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	"github.com/Sanjeever/termquay/internal/monitor"
)

func (a *AppService) aiFileAction(ctx context.Context, run *aiRun, name string, args aiToolArguments) (any, error) {
	path, err := aiRemotePath(args.Path, run.environment.OS)
	if err != nil {
		return nil, err
	}
	if name == "propose_edit" {
		doc, err := a.ReadRemoteFileEncoded(ctx, run.view.Workspace, path, args.Encoding)
		if err != nil {
			return nil, err
		}
		if strings.Count(doc.Content, args.Before) != 1 {
			return nil, appmessage.New("backend:agentEditMismatch", "替换内容必须在文件中恰好出现一次")
		}
		return map[string]string{"path": doc.Path, "revision": doc.Revision, "encoding": doc.Encoding, "status": "proposal_only"}, nil
	}
	log, err := a.ReadRemoteLog(ctx, run.view.Workspace, path, -1, false)
	if err != nil {
		return nil, err
	}
	return searchAILog(log, args.Search), nil
}

func searchAILog(log RemoteLogSlice, search string) map[string]any {
	matches := []string{}
	size := 0
	truncated := log.Start > 0
	for text := log.Content; text != ""; {
		i := strings.LastIndexByte(text, '\n')
		line := text[i+1:]
		if i < 0 {
			text = ""
		} else {
			text = text[:i]
		}
		if !strings.Contains(line, search) {
			continue
		}
		if len(matches) >= 80 || size+len(line) > 8192 {
			truncated = true
			break
		}
		matches = append(matches, line)
		size += len(line)
	}
	return map[string]any{"start": log.Start, "end": log.End, "matches_newest_first": matches, "truncated": truncated}
}

// CaptureAIReference returns a bounded preview. The caller must still attach and send it.
func (a *AppService) CaptureAIReference(ctx context.Context, workspace, name, arguments string) (ai.Reference, error) {
	a.aiMu.Lock()
	owner, err := a.aiAvailable(workspace)
	a.aiMu.Unlock()
	if err != nil {
		return ai.Reference{}, err
	}
	run := &aiRun{owner: owner, view: AIRunView{Workspace: workspace, Mode: "investigate"}, budgetRemaining: maxAIRunDuration}
	if !run.allows(name) || name == "load_skill" || name == "tool_search" {
		return ai.Reference{}, appmessage.New("backend:unknownAITool", "未知 AI 工具")
	}
	call := ai.ToolCall{Name: name, Arguments: arguments}
	args, err := validateAITool(call)
	if err != nil {
		return ai.Reference{}, err
	}
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	stop := context.AfterFunc(owner.ctx, cancel)
	defer stop()
	run.environment = a.aiEnvironment(ctx, run)
	result, state := a.invokeAITool(ctx, run, call, args)
	if state != "complete" {
		return ai.Reference{}, errors.New(result.Error)
	}
	if _, err = a.aiOwner(workspace, owner); err != nil {
		return ai.Reference{}, err
	}
	content, err := json.Marshal(map[string]any{"source": name, "arguments": json.RawMessage(arguments), "captured_at": time.Now().UTC(), "result": result})
	if err != nil {
		return ai.Reference{}, err
	}
	if len(content) > ai.MaxReferenceBytes {
		return ai.Reference{}, appmessage.New("backend:aIInputOrReferencesExceedTheLimit", "AI 输入或引用超过限制")
	}
	return ai.Reference{Workspace: workspace, Kind: "snapshot", Label: name, Text: string(content)}, nil
}

func (a *AppService) aiResources(ctx context.Context, workspace string) (any, error) {
	read := func(script string) ([]byte, error) {
		result, err := a.inspectLinux(ctx, workspace, script)
		if err != nil {
			return nil, err
		}
		if result.Truncated {
			return nil, appmessage.New("backend:systemSampleOutputTruncated", "系统采样输出已截断")
		}
		return []byte(result.Stdout), nil
	}
	first, err := read(monitor.Script)
	if err != nil {
		return nil, err
	}
	previous, err := monitor.Parse(first, time.Now(), nil)
	if err != nil {
		return nil, err
	}
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-time.After(500 * time.Millisecond):
	}
	second, err := read(monitor.Script)
	if err != nil {
		return nil, err
	}
	current, err := monitor.Parse(second, time.Now(), &previous)
	if err != nil {
		return nil, err
	}
	data, err := read(monitor.FileSystemScript)
	if err != nil {
		return nil, err
	}
	items, err := monitor.ParseFileSystems(data)
	if err != nil {
		return nil, err
	}
	return map[string]any{"system": current, "filesystems": items}, nil
}
