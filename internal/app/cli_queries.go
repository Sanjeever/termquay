package app

import (
	"context"
	"path"
	"strings"
	"time"

	"github.com/Sanjeever/termquay/internal/localapi"
)

func (a *AppService) readCLIWorkspace(ctx context.Context, r localapi.Request) localapi.Response {
	if r.Workspace == "" {
		return localapi.Failure("invalid_request", "必须提供精确工作区 ID", false)
	}
	a.mu.Lock()
	owner := a.workspaces[r.Workspace]
	valid := owner != nil && !a.closed && owner.ctx.Err() == nil
	a.mu.Unlock()
	if !valid {
		return localapi.Failure("workspace_unavailable", "SSH 工作区已断开或不存在", false)
	}
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	stop := context.AfterFunc(owner.ctx, cancel)
	defer stop()
	var value any
	var err error
	if strings.HasPrefix(r.Operation, "service.") || r.Operation == "port.list" {
		env := owner.terminal.Environment(ctx)
		if env.OS == "windows" {
			query := strings.Replace(r.Operation, ".", "_", 1)
			if err = aiToolUnavailable(env, query); err != nil {
				return localapi.Failure("query", err.Error(), false)
			}
			value, err = a.queryWindowsAI(ctx, r.Workspace, query, aiToolArguments{Search: r.Search, Unit: r.Unit}, env)
			if err != nil {
				return localapi.Failure("query", err.Error(), false)
			}
			return localapi.Result(value)
		}
	}
	switch r.Operation {
	case "file.list", "file.read":
		if !path.IsAbs(r.Path) || len(r.Path) > 4096 || strings.ContainsRune(r.Path, 0) {
			return localapi.Failure("invalid_request", "请提供有效的远端绝对路径", false)
		}
		if r.Operation == "file.list" {
			value, err = a.listCLIDirectory(ctx, r.Workspace, r.Path)
		} else {
			charset := r.Encoding
			if charset == "" {
				charset = "UTF-8"
			}
			value, err = a.ReadRemoteFileEncoded(ctx, r.Workspace, r.Path, charset)
		}
	case "service.list":
		value, err = a.ListLinuxServices(ctx, r.Workspace, r.Search)
	case "service.inspect":
		value, err = a.ReadLinuxServiceDetails(ctx, r.Workspace, r.Unit)
	case "service.logs":
		value, err = a.ReadLinuxServiceLog(ctx, r.Workspace, r.Unit)
	case "port.list":
		value, err = a.ListLinuxPorts(ctx, r.Workspace)
	case "container.list", "container.inspect", "container.logs":
		socket := r.Socket
		if socket == "" {
			socket = "/var/run/docker.sock"
		}
		switch r.Operation {
		case "container.list":
			value, err = a.ListContainers(ctx, r.Workspace, socket)
		case "container.inspect":
			value, err = a.InspectContainer(ctx, r.Workspace, socket, r.ID)
		case "container.logs":
			value, err = a.ReadContainerLogs(ctx, r.Workspace, socket, r.ID)
		}
	}
	if err != nil {
		return localapi.Failure("query", err.Error(), false)
	}
	return localapi.Result(value)
}
