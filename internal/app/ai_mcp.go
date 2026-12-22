package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/Sanjeever/termquay/internal/pi"
)

// Each approval opens a short-lived MCP client. Go owns the destination and
// transport. The worker receives neither a URL nor access to ambient credentials.
func (a *AppService) runMCP(ctx context.Context, endpoint string, args aiToolArguments) (json.RawMessage, error) {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	defer transport.CloseIdleConnections()
	client := http.Client{Transport: transport, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	var result json.RawMessage
	var failure error
	requests := 0
	invoked := false
	err := a.aiRuntime.Run(ctx, func(event pi.Event) (any, error) {
		switch event.Kind {
		case "start":
			return map[string]any{"mcp": map[string]any{"tool": args.Tool, "args": args.Args, "search": args.Search}}, nil
		case "http":
			requests++
			if requests > 16 {
				return nil, errors.New("MCP request limit exceeded")
			}
			var payload struct {
				Method  string
				Headers map[string]string
				Body    string
			}
			if err := json.Unmarshal([]byte(event.ID), &payload); err != nil {
				return nil, err
			}
			if payload.Method != "POST" && payload.Method != "DELETE" {
				return nil, errors.New("unsupported MCP method")
			}
			if payload.Method == "POST" {
				var call struct{ Method string }
				if err := json.Unmarshal([]byte(payload.Body), &call); err != nil {
					return nil, err
				}
				if call.Method == "tools/call" {
					if invoked || args.Tool == "" {
						return nil, errors.New("MCP call not authorized")
					}
					invoked = true
				}
			}
			req, err := http.NewRequestWithContext(ctx, payload.Method, endpoint, strings.NewReader(payload.Body))
			if err != nil {
				return nil, err
			}
			for name, value := range payload.Headers {
				if name == "accept" || name == "content-type" || strings.HasPrefix(name, "mcp-") {
					req.Header.Set(name, value)
				}
			}
			res, err := client.Do(req)
			if err != nil {
				return nil, err
			}
			defer res.Body.Close()
			data, err := io.ReadAll(io.LimitReader(res.Body, (512<<10)+1))
			if err != nil {
				return nil, err
			}
			if len(data) > 512<<10 {
				return nil, errors.New("MCP response too large")
			}
			if res.StatusCode >= 300 && res.StatusCode < 400 {
				return nil, fmt.Errorf("MCP redirect refused (%d)", res.StatusCode)
			}
			headers := map[string]string{}
			for _, name := range []string{"Content-Type", "Mcp-Session-Id", "Mcp-Protocol-Version"} {
				if v := res.Header.Get(name); v != "" {
					headers[name] = v
				}
			}
			return map[string]any{"status": res.StatusCode, "headers": headers, "text": string(data)}, nil
		case "mcp_result":
			if !json.Valid([]byte(event.ID)) || len(event.ID) > maxAIToolResultBytes {
				return nil, errors.New("invalid MCP result")
			}
			result = json.RawMessage(event.ID)
			var status struct{ IsError bool }
			if args.Tool != "" {
				if err := json.Unmarshal(result, &status); err != nil {
					return nil, err
				}
				if status.IsError {
					failure = errors.New("MCP tool reported an error")
				}
			}
		case "mcp_error":
			failure = errors.New(event.ID)
		case "done":
			if result == nil && failure == nil {
				return nil, errors.New("missing MCP result")
			}
		default:
			return nil, errors.New("invalid MCP worker event")
		}
		return struct{}{}, nil
	})
	return result, errors.Join(err, failure)
}
