package ai

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/cloudwego/eino/adk"
	"github.com/cloudwego/eino/components/model"
	"github.com/cloudwego/eino/components/tool"
	"github.com/cloudwego/eino/compose"
	"github.com/cloudwego/eino/schema"
	"github.com/eino-contrib/jsonschema"
)

// Agent binds one ADK run to the host's persistence and authorization callbacks.
type Agent struct {
	// Tools is the capability snapshot of the verified SSH instance.
	Tools []Tool
	// History supplies committed messages and their encrypted-history summary.
	History func(context.Context) ([]Message, string, error)
	// Complete streams a single provider response and commits it before tool dispatch.
	Complete func(context.Context, []Message, string, func(string) error) (Message, error)
	// Invoke validates and authorizes a single operation.
	Invoke func(context.Context, ToolCall) (string, error)
}

type hostTool struct {
	info   *schema.ToolInfo
	invoke func(context.Context, ToolCall) (string, error)
}

func (t hostTool) Info(context.Context) (*schema.ToolInfo, error) { return t.info, nil }

func (t hostTool) InvokableRun(ctx context.Context, args string, _ ...tool.Option) (string, error) {
	return t.invoke(ctx, ToolCall{ID: compose.GetToolCallID(ctx), Name: t.info.Name, Arguments: args})
}

type historyHandler struct {
	adk.BaseChatModelAgentMiddleware
	agent *Agent
}

// Replace the transient ADK transcript at each model boundary. The encrypted
// journal retains provider-native continuation blocks across compaction.
func (h *historyHandler) BeforeModelRewriteState(ctx context.Context, state *adk.ChatModelAgentState, _ *adk.ModelContext) (context.Context, *adk.ChatModelAgentState, error) {
	messages, summary, err := h.agent.History(ctx)
	if err != nil {
		return ctx, state, err
	}
	state.Messages = []*schema.Message{schema.SystemMessage(summary)}
	for _, m := range messages {
		msg := schemaMessage(m)
		msg.Extra = map[string]any{"original": m}
		state.Messages = append(state.Messages, msg)
	}
	return ctx, state, nil
}

func schemaMessage(m Message) *schema.Message {
	msg := &schema.Message{Role: schema.RoleType(m.Role), Content: m.Content, ToolCallID: m.ToolCallID}
	for i, c := range m.ToolCalls {
		msg.ToolCalls = append(msg.ToolCalls, schema.ToolCall{Index: &i, ID: c.ID, Type: "function", Function: schema.FunctionCall{Name: c.Name, Arguments: c.Arguments}})
	}
	return msg
}

type provider struct{ agent *Agent }

func (p provider) complete(ctx context.Context, input []*schema.Message, delta func(string) error) (*schema.Message, error) {
	if len(input) == 0 || input[0].Role != schema.System {
		return nil, errors.New("missing conversation context")
	}
	messages := make([]Message, 0, len(input)-1)
	for _, msg := range input[1:] {
		m, ok := msg.Extra["original"].(Message)
		if !ok {
			return nil, errors.New("invalid conversation continuation")
		}
		messages = append(messages, m)
	}
	result, err := p.agent.Complete(ctx, messages, input[0].Content, delta)
	if err != nil {
		return nil, err
	}
	return schemaMessage(result), nil
}

func (p provider) Generate(ctx context.Context, input []*schema.Message, _ ...model.Option) (*schema.Message, error) {
	return p.complete(ctx, input, func(string) error { return ctx.Err() })
}

func (p provider) Stream(ctx context.Context, input []*schema.Message, _ ...model.Option) (*schema.StreamReader[*schema.Message], error) {
	reader, writer := schema.Pipe[*schema.Message](8)
	go func() {
		defer writer.Close()
		msg, err := p.complete(ctx, input, func(text string) error {
			if writer.Send(schema.AssistantMessage(text, nil), nil) {
				return context.Canceled
			}
			return ctx.Err()
		})
		if err != nil {
			writer.Send(nil, err)
			return
		}
		// Only a fully parsed and durably saved response may expose tool calls.
		msg.Content = ""
		writer.Send(msg, nil)
	}()
	return reader, nil
}

func (a *Agent) Run(ctx context.Context, prompt string) error {
	tools := make([]tool.BaseTool, 0, len(a.Tools))
	for _, decl := range a.Tools {
		var params jsonschema.Schema
		if err := json.Unmarshal(decl.Parameters, &params); err != nil {
			return err
		}
		tools = append(tools, hostTool{info: &schema.ToolInfo{Name: decl.Name, Desc: decl.Description, ParamsOneOf: schema.NewParamsOneOfByJSONSchema(&params)}, invoke: a.Invoke})
	}
	agent, err := adk.NewChatModelAgent(ctx, &adk.ChatModelAgentConfig{
		Name: "termquay", Description: "Assist with one verified SSH session",
		Model: provider{agent: a}, MaxIterations: 128,
		ToolsConfig: adk.ToolsConfig{ToolsNodeConfig: compose.ToolsNodeConfig{Tools: tools, ExecuteSequentially: true}},
		Handlers:    []adk.ChatModelAgentMiddleware{&historyHandler{agent: a}},
	})
	if err != nil {
		return err
	}
	events := agent.Run(ctx, &adk.AgentInput{Messages: []*schema.Message{schema.UserMessage(prompt)}, EnableStreaming: true})
	var result error
	for {
		event, ok := events.Next()
		if !ok {
			return result
		}
		if event.Err != nil && result == nil {
			result = event.Err
		}
		if event.Output != nil && event.Output.MessageOutput != nil {
			if _, err := event.Output.MessageOutput.GetMessage(); err != nil && result == nil {
				result = err
			}
		}
	}
}
