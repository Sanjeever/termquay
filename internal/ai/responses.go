package ai

import (
	"encoding/json"
	"errors"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	"strings"
)

func responsesRequest(c Config, r Request) any {
	input := []any{}
	for _, m := range r.Messages {
		if m.Role == "tool" {
			input = append(input, map[string]any{"type": "function_call_output", "call_id": m.ToolCallID, "output": m.Content})
		} else if m.Protocol == "responses" && m.Native != "" {
			var items []json.RawMessage
			if json.Unmarshal([]byte(m.Native), &items) == nil {
				for _, item := range items {
					input = append(input, item)
				}
			}
		} else {
			if m.ModelContent() != "" {
				input = append(input, map[string]any{"role": m.Role, "content": m.ModelContent()})
			}
			for _, call := range m.ToolCalls {
				input = append(input, map[string]any{"type": "function_call", "call_id": call.ID, "name": call.Name, "arguments": call.Arguments})
			}
		}
	}
	payload := map[string]any{"model": c.Model, "stream": true, "instructions": r.System, "input": input, "store": false, "include": []string{"reasoning.encrypted_content"}, "truncation": "disabled"}
	if c.Effort != "" {
		reasoning := map[string]string{"effort": c.Effort}
		if r.OnSummary != nil {
			reasoning["summary"] = "auto"
		}
		payload["reasoning"] = reasoning
	}
	if len(r.Tools) > 0 {
		tools := []any{}
		for _, t := range r.Tools {
			tools = append(tools, map[string]any{"type": "function", "name": t.Name, "description": t.Description, "parameters": t.Parameters, "strict": false})
		}
		payload["tools"] = tools
	}
	if r.ForceTool != "" {
		payload["tool_choice"] = map[string]any{"type": "function", "name": r.ForceTool}
	}
	if r.TextOnly {
		payload["tool_choice"] = "none"
	}
	return payload
}

func responsesParser(r *Response, delta func(string) error, onSummary func(string)) func(string) (bool, error) {
	arguments := map[int]string{}
	var previewBytes int
	return func(data string) (bool, error) {
		var e struct {
			Type        string `json:"type"`
			Delta       string `json:"delta"`
			OutputIndex int    `json:"output_index"`
			Message     string `json:"message"`
			Response    struct {
				Status string            `json:"status"`
				Output []json.RawMessage `json:"output"`
				Usage  Usage             `json:"usage"`
				Error  *struct {
					Message string `json:"message"`
				} `json:"error"`
			} `json:"response"`
		}
		if err := json.Unmarshal([]byte(data), &e); err != nil {
			return false, err
		}
		switch e.Type {
		case "error":
			return false, errors.New("模型流错误: " + e.Message)
		case "response.failed", "response.incomplete":
			message := e.Type
			if e.Response.Error != nil {
				message += ": " + e.Response.Error.Message
			}
			return false, errors.New(message)
		case "response.reasoning_summary_text.delta":
			previewBytes += len(e.Delta)
			if previewBytes > MaxResponseBytes {
				return false, appmessage.New("backend:modelResponseExceedsTheLimit", "模型响应超过限制")
			}
			if onSummary != nil {
				onSummary(e.Delta)
			}
		case "response.output_text.delta":
			return false, appendText(r, e.Delta, delta)
		case "response.refusal.delta":
			return false, errors.New("模型拒绝回复: " + e.Delta)
		case "response.function_call_arguments.delta":
			if e.OutputIndex < 0 || e.OutputIndex >= MaxResponseBlocks {
				return false, appmessage.New("backend:invalidResponsesOutputIndex", "Responses 输出序号无效")
			}
			arguments[e.OutputIndex] += e.Delta
			if len(arguments[e.OutputIndex]) > MaxArgumentsBytes {
				return false, appmessage.New("backend:modelToolArgumentsExceedTheLimit", "模型工具参数超过限制")
			}
		case "response.completed":
			if e.Response.Status != "completed" || e.Response.Output == nil {
				return false, appmessage.New("backend:invalidResponsesCompletionState", "Responses 回复状态无效")
			}
			if len(e.Response.Output) > MaxResponseBlocks {
				return false, appmessage.New("backend:invalidResponsesOutputIndex", "Responses 输出序号无效")
			}
			text := ""
			var summary strings.Builder
			for i, raw := range e.Response.Output {
				var item struct {
					Type      string `json:"type"`
					CallID    string `json:"call_id"`
					Name      string `json:"name"`
					Arguments string `json:"arguments"`
					Summary   []struct {
						Type string `json:"type"`
						Text string `json:"text"`
					} `json:"summary"`
					Content []struct {
						Type string `json:"type"`
						Text string `json:"text"`
					} `json:"content"`
				}
				if err := json.Unmarshal(raw, &item); err != nil {
					return false, err
				}
				switch item.Type {
				case "message":
					for _, part := range item.Content {
						if part.Type != "output_text" {
							return false, errors.New("Responses 返回不支持的消息内容: " + part.Type)
						}
						text += part.Text
					}
				case "function_call":
					if args, ok := arguments[i]; ok && args != item.Arguments {
						return false, appmessage.New("backend:responsesToolArgumentsDifferFromTheCompletedItem", "Responses 工具参数与完成项不一致")
					}
					r.Message.ToolCalls = append(r.Message.ToolCalls, ToolCall{ID: item.CallID, Name: item.Name, Arguments: item.Arguments})
					if len(r.Message.ToolCalls) > MaxToolCalls {
						return false, appmessage.New("backend:modelToolCallCountExceedsTheLimit", "模型单批工具调用超过协议保护上限")
					}
				case "reasoning":
					for _, part := range item.Summary {
						if part.Type == "summary_text" && part.Text != "" {
							if summary.Len() != 0 {
								summary.WriteByte('\n')
							}
							summary.WriteString(part.Text)
							if summary.Len() > MaxResponseBytes {
								return false, appmessage.New("backend:modelResponseExceedsTheLimit", "模型响应超过限制")
							}
						}
					}
				default:
					return false, errors.New("Responses 返回不支持的输出类型: " + item.Type)
				}
			}
			if text != r.Message.Content {
				return false, appmessage.New("backend:responsesStreamedTextDiffersFromTheCompletedItem", "Responses 流式文本与完成项不一致")
			}
			b, err := json.Marshal(e.Response.Output)
			if err != nil {
				return false, err
			}
			r.Message.Native = string(b)
			r.Summary = summary.String()
			r.Usage = e.Response.Usage
			return true, nil
		}
		return false, nil
	}
}
