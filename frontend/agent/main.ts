import { createInterface } from 'node:readline';
import { runAgentLoop, type AgentTool } from '@earendil-works/pi-agent-core';
import {
  createAssistantMessageEventStream,
  type AssistantMessage,
  type Model,
} from '@earendil-works/pi-ai';

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
const replies = input[Symbol.asyncIterator]();

interface Reply {
  /** Model identifier, without provider credentials. */
  model: string;
  /** Host-approved tool declarations. */
  tools: { name: string; description: string; parameters: object }[];
  /** User, assistant or tool text. */
  text: string;
  /** Complete provider calls, retained verbatim by Go. */
  calls?: { name: string; id: string; arguments: string }[];
  /** Usage reported by the provider. */
  input_tokens: number;
  /** Generated token count. */
  output_tokens: number;
}

// Only one outstanding request. The host acknowledges storage before the next action.
async function exchange(kind: string, id?: string): Promise<Reply> {
  process.stdout.write(JSON.stringify({ kind, id }) + '\n');
  const line = await replies.next();
  if (line.done) throw new Error('Agent host disconnected');
  return JSON.parse(line.value);
}

async function main() {
  const init = await exchange('start');
  const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const model: Model<'termquay'> = {
    id: init.model,
    name: init.model,
    provider: 'termquay',
    api: 'termquay',
    baseUrl: '',
    reasoning: false,
    input: ['text'],
    cost,
    contextWindow: 0,
    maxTokens: 0,
  };
  const tools: AgentTool[] = init.tools.map((tool) => ({
    ...tool,
    label: tool.name,
    async execute(id) {
      const result = await exchange('tool', id);
      return { content: [{ type: 'text', text: result.text }], details: undefined };
    },
  }));
  async function queue(kind: string) {
    const { text } = await exchange(kind);
    return text ? [{ role: 'user' as const, content: text, timestamp: Date.now() }] : [];
  }
  await runAgentLoop(
    [{ role: 'user', content: init.text, timestamp: Date.now() }],
    { messages: [], tools },
    {
      model,
      toolExecution: 'sequential',
      convertToLlm: (messages) => messages,
      getSteeringMessages: () => queue('steer'),
      getFollowUpMessages: () => queue('follow_up'),
    },
    async (event) => {
      if (event.type === 'tool_execution_end') {
        await exchange(event.isError ? 'invalid' : 'result', event.toolCallId);
      }
    },
    undefined,
    async () => {
      // The bridge provider streams directly to Wails. Pi receives complete batches only.
      const response = await exchange('model');
      const input = response.input_tokens;
      const output = response.output_tokens;
      const message: AssistantMessage = {
        role: 'assistant',
        model: model.id,
        provider: model.provider,
        api: model.api,
        timestamp: Date.now(),
        stopReason: response.calls?.length ? 'toolUse' : 'stop',
        usage: {
          input,
          output,
          cacheRead: 0,
          cacheWrite: 0,
          totalTokens: input + output,
          cost: { ...cost, total: 0 },
        },
        content: response.text ? [{ type: 'text', text: response.text }] : [],
      };
      for (const call of response.calls ?? []) {
        message.content.push({
          type: 'toolCall',
          id: call.id,
          name: call.name,
          arguments: JSON.parse(call.arguments),
        });
      }
      const stream = createAssistantMessageEventStream();
      stream.push({ type: 'done', reason: response.calls?.length ? 'toolUse' : 'stop', message });
      return stream;
    },
  );
  process.stdout.write('{"kind":"done"}\n');
}

try {
  await main();
} finally {
  input.close();
}
