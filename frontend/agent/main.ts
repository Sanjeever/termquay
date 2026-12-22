import { createInterface } from 'node:readline';
import { createToolSearchExtension } from 'termquay:pi-tool-search';
import { McpClient, StreamableHttpTransport } from '@earendil-works/pi-mcp';
import { runAgentLoop, type AgentTool } from '@earendil-works/pi-agent-core';
import {
  createAssistantMessageEventStream,
  type AssistantMessage,
  type Model,
} from '@earendil-works/pi-ai';

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
const replies = input[Symbol.asyncIterator]();

interface Reply {
  /** An isolated, approved MCP operation. */
  mcp?: { tool: string; args: Record<string, unknown>; search: string };
  /** HTTP status from the host transport. */
  status: number;
  /** Filtered MCP response headers. */
  headers: Record<string, string>;
  /** Model identifier, without provider credentials. */
  model: string;
  /** Host-approved tool declarations. */
  tools: { name: string; description: string; parameters: object; deferred?: boolean }[];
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
async function exchange(kind: string, id?: string, loaded?: string[]): Promise<Reply> {
  process.stdout.write(JSON.stringify({ kind, id, loaded }) + '\n');
  const line = await replies.next();
  if (line.done) throw new Error('Agent host disconnected');
  return JSON.parse(line.value);
}

function searchExtension(tools: Reply['tools']) {
  const catalog = tools.map((tool) => ({
    ...tool,
    exposure: tool.deferred ? ('deferred' as const) : ('direct' as const),
  }));
  let active = tools.filter((tool) => !tool.deferred).map((tool) => tool.name);
  let search:
    | ((id: string, params: { query: string; limit?: number }) => Promise<string[]>)
    | undefined;
  createToolSearchExtension()({
    getAllTools: () => catalog,
    getActiveTools: () => active.slice(),
    setActiveTools: (names) => {
      active = names;
    },
    registerTool(tool) {
      if (tool.name !== 'tool_search' || search)
        throw new Error('Unexpected Pi extension registration');
      search = async (id, params) => (await tool.execute(id, params)).details.loaded;
    },
  });
  if (!search) throw new Error('Missing Pi tool_search');
  return search;
}

async function main() {
  const init = await exchange('start');
  if (init.mcp) {
    await invokeMcp(init.mcp);
    process.stdout.write('{"kind":"done"}\n');
    return;
  }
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
  const search = searchExtension(init.tools);
  const tools: AgentTool[] = init.tools.map((tool) => ({
    ...tool,
    label: tool.name,
    async execute(id, params) {
      let loaded: string[] | undefined;
      if (tool.name === 'tool_search') {
        if (
          !params ||
          typeof params !== 'object' ||
          !('query' in params) ||
          typeof params.query !== 'string'
        )
          throw new Error('Invalid tool query');
        const limit =
          'limit' in params && typeof params.limit === 'number' ? params.limit : undefined;
        loaded = await search(id, { query: params.query, limit });
      }
      const result = await exchange('tool', id, loaded);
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
      // The host already persisted this batch and rebuilds the next request from
      // its compacted transcript. Do not retain a second full history in the worker.
      prepareNextTurn: ({ newMessages }) => {
        newMessages.length = 0;
        return { context: { messages: [], tools } };
      },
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

async function invokeMcp(action: NonNullable<Reply['mcp']>) {
  const client = new McpClient({ name: 'termquay', version: '1', requestTimeoutMs: 20000 });
  const transport = new StreamableHttpTransport({
    url: 'https://mcp.invalid/',
    openGetStream: false,
    reconnect: { maxRetries: 0 },
    maxMessageBytes: 512 * 1024,
    fetch: async (_url, init) => {
      const headers = Object.fromEntries(new Headers(init?.headers).entries());
      const r = await exchange(
        'http',
        JSON.stringify({ method: init?.method, headers, body: init?.body }),
      );
      return new Response(r.text || null, { status: r.status, headers: r.headers });
    },
  });
  try {
    await client.connect(transport);
    const value = action.tool
      ? await client.callTool(action.tool, action.args)
      : (await client.listTools()).filter((t) =>
          (t.name + ' ' + (t.description ?? ''))
            .toLowerCase()
            .includes(action.search.toLowerCase()),
        );
    const text = JSON.stringify(value);
    if (Buffer.byteLength(text) > 16384)
      throw new Error('MCP result exceeds 16 KiB. Narrow the search.');
    await exchange('mcp_result', text);
  } catch (e) {
    await exchange('mcp_error', e instanceof Error ? e.message.slice(0, 1024) : 'MCP failed');
  } finally {
    await client.close();
  }
}

try {
  await main();
} finally {
  input.close();
}
