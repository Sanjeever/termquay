package app

import (
	"errors"
	"strings"

	"github.com/Sanjeever/termquay/internal/ai"
)

// Discovery can only reveal capabilities already granted by mode and SSH owner.
type aiToolSet struct {
	// all is the complete, permission-filtered Pi catalog.
	all []ai.Tool
	// deferred holds declarations not yet returned to the provider.
	deferred map[string]ai.Tool
	// active is snapshotted when a provider request starts.
	active []ai.Tool
}

func (run *aiRun) toolSet() aiToolSet {
	var set aiToolSet
	if run.view.Mode == "ask" {
		return set
	}
	set.deferred = map[string]ai.Tool{}
	var names, servers []string
	for _, item := range run.library.Items {
		if item.Kind == "mcp" {
			servers = append(servers, item.Name+" "+item.Description)
		}
	}
	for _, tool := range aiToolsForEnvironment(run.environment) {
		if !run.allows(tool.Name) {
			continue
		}
		if strings.HasPrefix(tool.Name, "mcp_") {
			if len(servers) == 0 {
				continue
			}
			tool.Description += " Servers: " + strings.Join(servers, ", ")
		}
		switch tool.Name {
		case "log_search", "process_inspect", "container_stats", "service_logs", "container_logs", "mcp_call":
			set.deferred[tool.Name] = tool
			names = append(names, tool.Name)
		default:
			set.active = append(set.active, tool)
		}
		set.all = append(set.all, tool)
	}
	for i := range set.active {
		if set.active[i].Name == "tool_search" {
			set.active[i].Description += " Deferred: " + strings.Join(names, ", ")
		}
	}
	return set
}

func (set *aiToolSet) load(names []string, limit int) (AIToolResult, string) {
	if limit == 0 {
		limit = 8
	}
	if limit < 1 || limit > 8 || len(names) > limit {
		return boundedAIToolResult(nil, errors.New("invalid Pi tool search result count"))
	}
	seen := map[string]bool{}
	for _, name := range names {
		if _, ok := set.deferred[name]; !ok || seen[name] {
			return boundedAIToolResult(nil, errors.New("Pi selected an unavailable tool"))
		}
		seen[name] = true
	}
	for _, name := range names {
		set.active = append(set.active, set.deferred[name])
		delete(set.deferred, name)
	}
	return boundedAIToolResult(map[string]any{"loaded": names}, nil)
}
