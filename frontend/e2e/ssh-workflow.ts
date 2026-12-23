import { expect, type Page } from '@playwright/test';

export async function sshWorkflow(
  page: Page,
  language = 'en',
  autoForward = false,
  compactSSH = false,
  showFiles = true,
  assistantTurns?: unknown[],
  approval = false,
) {
  const fixture = await mockSSH(page, autoForward, assistantTurns, approval);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(
    `/e2e/workflow.html?scene=ssh&language=${language}&theme=${autoForward && language === 'zh-CN' ? 'dark' : 'light'}&compactSSH=${compactSSH}`,
  );
  await expect(page.locator('.file-panel [data-tree-path="/config"]')).toBeVisible();
  if (!showFiles) await page.locator('[data-workspace-tool="files"]').click();
  await fixture.connected();
  return fixture;
}

export async function mockSSH(
  page: Page,
  autoForward = false,
  assistantTurns?: unknown[],
  approval = false,
) {
  const calls: { method: number; args: unknown[] }[] = [];
  const forwards: unknown[] = [];
  const inputs: string[] = [];
  const sockets: { send(data: Buffer): void; id: string; terminal: boolean; ai: boolean }[] = [];
  let terminalNumber = 1;
  await page.routeWebSocket('**/ssh-fixture/*', (socket) => {
    const entry = {
      send: (data: Buffer) => socket.send(data),
      id: '',
      terminal: socket.url().endsWith('/terminal'),
      ai: socket.url().endsWith('/ai'),
    };
    sockets.push(entry);
    socket.onMessage((data) => {
      const frame = Buffer.isBuffer(data) ? data : Buffer.from(data);
      if (frame[0] === 0) inputs.push(frame.subarray(1).toString('utf8'));
      else if (frame[0] !== 1) entry.id = frame.toString('utf8');
    });
    if (entry.terminal) socket.send(Buffer.from('\x1b[?2004h'));
  });
  await page.route('**/wails/runtime*', async (route) => {
    const body = route.request().postDataJSON();
    const method = body?.args?.methodID;
    const args = body?.args?.args || [];
    let value: unknown = null;
    if (body?.object === 0) calls.push({ method, args });
    if (assistantTurns && method === 3529512205)
      value = {
        enabled: true,
        protocol: 'responses',
        model: 'main',
        profiles: {
          small: { model: 'mini', protocol: 'chat_completions' },
          other: { model: 'alternate', protocol: 'messages' },
        },
      };
    else if (method === 4285118171)
      value = {
        items: [
          {
            kind: 'skill',
            name: 'nginx',
            description: 'Check upstream errors',
            content: 'Review listener settings',
            builtin: true,
          },
          {
            kind: 'skill',
            name: 'logs',
            description: 'Inspect log entries',
            content: 'Review recent entries',
            builtin: false,
          },
          {
            kind: 'prompt',
            name: 'model',
            description: 'Inspect model',
            content: 'Inspect $ARGUMENTS',
            builtin: false,
          },
        ],
      };
    else if (method === 1802899607)
      value = { workspace: 'host-a', kind: 'snapshot', text: args[2], terminal: '' };
    else if (method === 3243110741 && approval)
      value = {
        workspace: 'host-a',
        id: 'turn',
        conversation_id: 'conversation',
        state: 'awaiting_approval',
        mode: 'agent',
        model: 'main',
        pending: {
          shell: 'sh',
          token: crypto.randomUUID(),
          call: {
            id: 'pending',
            name: 'exec',
            arguments: JSON.stringify({ script: 'pwd', timeout_seconds: 10 }),
          },
        },
      };
    else if (method === 3243110741)
      value = { workspace: 'host-a', conversation_id: 'conversation', state: 'idle' };
    else if (method === 2699538183)
      value = {
        current_target: 'alpha',
        conversation: { id: 'conversation', target: 'alpha' },
        messages: [
          {
            seq: 1,
            run_id: 'first',
            state: 'complete',
            message: { role: 'user', content: 'Check the service' },
          },
          {
            seq: 2,
            run_id: 'first',
            state: 'complete',
            elapsed_ms: 1320,
            summary: 'Checked the service state.',
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [
                { id: 'one', name: 'service_list', arguments: '{}' },
                { id: 'two', name: 'port_list', arguments: '{}' },
              ],
            },
          },
          {
            seq: 3,
            run_id: 'first',
            state: 'complete',
            elapsed_ms: 420,
            message: { role: 'tool', tool_call_id: 'one' },
            result: { data: '[]' },
          },
          {
            seq: 4,
            run_id: 'first',
            state: 'complete',
            elapsed_ms: 140,
            message: { role: 'tool', tool_call_id: 'two' },
            result: { data: '[]' },
          },
          {
            seq: 5,
            run_id: 'first',
            state: 'complete',
            elapsed_ms: 800,
            message: { role: 'assistant', content: 'No active listeners were reported.' },
          },
        ],
      };
    else if (method === 3303965895) value = { id: 'conversation' };
    else if (method === 1996449905) {
      assistantTurns?.push(args[0]);
      value = { workspace: 'host-a', state: 'complete' };
    } else if (method === 504709045 || method === 2404688278) {
      const path = args[1] || (method === 504709045 ? '/' : args[0] ? '/remote' : '/local');
      const prefix = path === '/' ? '' : path;
      value = {
        path,
        parent: path.slice(0, path.lastIndexOf('/')) || '/',
        truncated: false,
        entries: [
          ...['config', 'subdir'].map((name) => ({
            name,
            path: `${prefix}/${name}`,
            directory: true,
            symlink: false,
            mode: 'drwxr-xr-x',
            size: 0,
            modified: 1700000000000,
          })),
          {
            name: 'release.conf',
            path: `${prefix}/release.conf`,
            directory: false,
            symlink: false,
            mode: '-rw-r--r--',
            size: 2048,
            modified: 1700000000000,
          },
        ],
      };
    } else if (method === 482496204)
      value = {
        path: args[1],
        content: 'original file\n',
        revision: 'v1',
        encoding: 'UTF-8',
        line_ending: 'LF',
        bom: false,
      };
    else if (method === 3975293328)
      value = autoForward
        ? [
            {
              name: 'Database',
              auto_start: true,
              spec: {
                kind: 'local',
                bind_host: '127.0.0.1',
                bind_port: 13306,
                target_host: '127.0.0.1',
                target_port: 3306,
                allow_public: false,
              },
            },
          ]
        : [];
    else if (method === 4013407056) {
      value = {
        id: 'forward-1',
        workspace: args[0],
        spec: args[1],
        info: {
          state: 'running',
          address: '127.0.0.1:13306',
          active: 0,
          error: '',
        },
      };
      forwards.push(value);
    } else if (method === 495421101) value = forwards;
    else if (method === 272076810) value = { id: `host-a-terminal-${++terminalNumber}` };
    else if (method === 1375116584)
      value = {
        id: 'preview-ssh',
        direction: 'download',
        local: args[3],
        remote: args[1],
        entries: [],
      };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(value),
    });
  });
  return {
    connected: () => expect.poll(() => sockets.length).toBe(2),
    calls,
    inputs,
    async streamReply(revision: number, text: string) {
      await expect
        .poll(() => sockets.some((socket) => socket.ai && socket.id === 'host-a'))
        .toBe(true);
      const frame = {
        workspace: 'host-a',
        conversation_id: 'conversation',
        id: 'live',
        state: 'running',
        mode: 'agent',
        revision,
        live_text: text,
      };
      sockets
        .find((socket) => socket.ai && socket.id === 'host-a')!
        .send(Buffer.from(JSON.stringify(frame)));
    },
    send(data: string) {
      for (const socket of sockets) {
        if (socket.terminal) socket.send(Buffer.from(data));
      }
    },
    directory(path: string, host = 'app.example.invalid', terminal?: string) {
      for (const socket of sockets) {
        if (socket.terminal && (!terminal || socket.id === terminal))
          socket.send(Buffer.from(`\x1b]7;file://${host}${path}\x07`));
      }
    },
  };
}
