import { expect, test, type Page } from '@playwright/test';

test('an exact host search connects from its catalog row and leaves retry beside the error', async ({
  page,
}) => {
  const calls: string[] = [];
  let finishAttempt!: () => void;
  const pending = new Promise<void>((resolve) => {
    finishAttempt = resolve;
  });
  await page.route('**/wails/runtime*', async (route) => {
    const request = route.request().postDataJSON()?.args;
    const method = request?.methodID;
    let value: unknown = null;
    if (method === 3198086081)
      value = {
        groups: [],
        session_only: true,
        connections: ['Build server mirror', 'Build server'].map((name, index) => ({
          id: `build-${index}`,
          name,
          group_id: '',
          protocol: 'ssh',
          host: `build-${index}.example.invalid`,
          port: 22,
          username: 'deploy',
          credential_id: '',
        })),
      };
    else if (method === 3288919527) value = { locked: false, available: false, idle_minutes: 0 };
    else if (method === 1509178199) value = { enabled: false, drafts: [] };
    else if (method === 2326168153 || method === 2007269789) value = {};
    else if (method === 841988121) value = { entries: [], active: '' };
    else if (method === 1630420637) value = { sessions: {}, job: '' };
    else if (method === 1921920895) {
      calls.push(request.args[0]);
      await pending;
      await route.fulfill({
        status: 500,
        json: { kind: 'RuntimeError', message: 'SSH authentication failed' },
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(value),
    });
  });
  await page.goto('/');
  const target = page.locator('.connection-row').filter({
    has: page.getByRole('button', { name: 'Connect to Build server', exact: true }),
  });
  await expect(target).toBeVisible();
  await page.getByRole('button', { name: 'Command search', exact: true }).click();
  const search = page.getByRole('combobox');
  await search.fill('Build server');
  await expect(page.getByRole('option').first()).toContainText('build-1.example.invalid');
  await search.press('Enter');
  await expect(target.getByRole('status')).toContainText(/connecting/i);
  await expect(
    target.getByRole('button', { name: 'Cancel connection', exact: true }),
  ).toBeVisible();
  finishAttempt();
  await expect(target.getByRole('alert')).toHaveText('SSH authentication failed', {
    useInnerText: true,
  });
  await target.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect.poll(() => calls).toEqual(['build-1', 'build-1']);
});
import { demoSamples } from '../src/features/demo/data';

test('catalog column controls preserve the row connection action', async ({ page }) => {
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.goto('/e2e/workflow.html?scene=connections&language=en');
  const row = page
    .locator('.connection-row')
    .filter({
      has: page.getByRole('button', { name: /^Switch to / }),
    })
    .first();
  const name = await row.locator('.connection-select').getAttribute('aria-label');
  const host = row.locator('.connection-host');
  await expect(host).toBeVisible();
  await page.getByRole('button', { name: 'Connection columns' }).click();
  const address = page.getByRole('checkbox', { name: 'Address', exact: true });
  await address.uncheck();
  await expect(host).toHaveCount(0);
  await expect(page.getByRole('slider', { name: 'Address column width' })).toBeDisabled();
  await page.getByRole('button', { name: 'Reset columns' }).click();
  await expect(host).toBeVisible();
  const width = page.getByRole('slider', { name: 'Address column width' });
  await width.focus();
  await width.press('End');
  expect((await row.locator('.connection-address-text').boundingBox())?.width).toBe(360);
  await page.keyboard.press('Escape');
  await row.getByRole('button', { name: `Switch to ${name}`, exact: true }).click();
  await expect(page.locator('.xterm')).toBeVisible();
});

test('address copy is independent of connection selection and excludes the port', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(text: string) {
          copied = text;
        },
        async readText() {
          return copied;
        },
      },
    });
  });
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.goto('/e2e/workflow.html?scene=connections&language=en');
  const row = page.locator('.connection-row').first();
  const address = (await row.locator('.connection-host').textContent())!;
  const selected = await row.getAttribute('class');
  await row.getByRole('button', { name: `Copy address ${address}`, exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(address);
  await expect(row).toHaveAttribute('class', selected!);
  await expect(row.locator('.connection-port')).toHaveText(/^\d+$/);
  const bounds = await row.locator('.connection-port').boundingBox();
  const host = await row.locator('.connection-address-text').boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(host!.x + host!.width);
});

for (const language of ['en', 'zh-CN']) {
  test(`connection actions and states stay visible through resizing and zoom (${language})`, async ({
    page,
  }) => {
    await page.route('**/wails/runtime*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
    );
    await page.goto(`/e2e/workflow.html?scene=connections&language=${language}`);
    for (const width of [1440, 1024, 900]) {
      await page.setViewportSize({ width, height: 900 });
      const states = page
        .locator('.connection-session-state')
        .filter({ hasText: /Connected|已连接/ });
      await expect(states).toHaveCount(2);
      for (const state of await states.all()) {
        await expect(state).toBeVisible();
        expect(await state.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
          true,
        );
      }
      const list = page.getByRole('region', {
        name: language === 'en' ? 'Saved connections' : '已保存连接',
      });
      const connect = list.locator('.catalog-connect:enabled').first();
      for (const zoom of [1, 1.5, 2]) {
        await page.evaluate((value) => {
          document.documentElement.style.zoom = String(value);
        }, zoom);
        const compact = width !== 1440 || zoom > 1;
        const protocol = list.locator('.connection-protocol.catalog-column-sort');
        if (compact) await expect(protocol).toBeHidden();
        else await expect(protocol).toBeVisible();
        await expect(connect).toBeInViewport();
        expect(await list.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
          true,
        );
      }
      await page.evaluate(() => {
        document.documentElement.style.zoom = '';
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await page.setViewportSize({ width: 900, height: 600 });
    await page.locator('.catalog-connect:enabled').first().click();
    await expect(page.locator('.xterm:visible')).toBeVisible();
  });

  test(`workspace tools retain editor content and remain reachable beside narrow panels (${language})`, async ({
    page,
  }) => {
    await page.route('**/wails/runtime*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      `/e2e/workflow.html?scene=editor&language=${language}&theme=${language === 'en' ? 'dark' : 'light'}`,
    );
    const editor = page.locator('.cm-editor:visible');
    await expect(editor).toBeVisible();
    const instance = await editor.elementHandle();
    const content = editor.locator('.cm-content');
    await content.click();
    await page.keyboard.press('ControlOrMeta+Home');
    await page.keyboard.type('# unsaved\n');
    const toolbar = page.locator('.ssh-toolbar:visible');
    const files = toolbar.locator('[data-workspace-tool="files"]');
    const monitor = toolbar.locator('[data-workspace-tool="monitor"]');
    await files.focus();
    await page.keyboard.press('ArrowRight');
    await expect(monitor).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(monitor).toHaveAttribute('aria-pressed', 'true');
    await page.setViewportSize({ width: 760, height: 650 });
    await monitor.click();
    await expect(page.locator('.monitor-dock:visible')).toBeVisible();
    await expect
      .poll(async () => {
        const dock = await page.locator('.monitor-dock:visible').boundingBox();
        const tools = await toolbar.boundingBox();
        return tools!.y + tools!.height - dock!.y;
      })
      .toBeLessThanOrEqual(1);
    await files.click();
    await expect(page.locator('.file-dock:visible')).toBeVisible();
    await files.click();
    expect(await editor.evaluate((element, original) => element === original, instance)).toBe(true);
    await expect(content).toContainText('# unsaved');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

test('file selection actions collapse without leaving a gap above the directory tree', async ({
  page,
}) => {
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.goto('/e2e/workflow.html');
  await page.getByRole('button', { name: 'File tree', exact: true }).click();
  const panel = page.locator('.file-panel');
  const actions = panel.locator('.file-selection');
  const tree = panel.getByRole('tree');
  const file = tree.getByRole('treeitem', { name: 'nginx.conf', exact: true });
  await expect(file).toBeVisible();
  for (const [language, colorScheme] of [
    ['English', 'light'],
    ['Chinese', 'dark'],
  ] as const) {
    await page.getByRole('button', { name: language, exact: true }).click();
    await page.emulateMedia({ colorScheme });
    for (const width of [220, 300, 420]) {
      await page.locator('.file-dock').evaluate((element, width) => {
        element.style.width = `${width}px`;
      }, width);
      await expect(actions).toBeHidden();
      const path = await panel.locator('.path-form').boundingBox();
      expect((await tree.boundingBox())!.y - path!.y - path!.height).toBeLessThanOrEqual(8);
      await file.focus();
      await page.keyboard.press('Space');
      await expect(actions).toBeVisible();
      await expect(file).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('Space');
      await expect(actions).toBeHidden();
      await expect(file).toHaveAttribute('aria-selected', 'false');
      expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true,
      );
    }
  }
  await file.focus();
  await page.keyboard.press('ControlOrMeta+a');
  await expect(actions.getByRole('checkbox')).toBeChecked();
  await actions.getByRole('checkbox').uncheck();
  await expect(actions).toBeHidden();
});

test('narrow monitoring and workspace controls remain readable in both languages', async ({
  page,
}) => {
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.setViewportSize({ width: 620, height: 650 });
  await page.goto('/e2e/workflow.html');
  for (const language of ['English', 'Chinese']) {
    await page.getByRole('button', { name: language, exact: true }).click();
    const panel = page.locator('.monitor-panel');
    const charts = panel.locator('.monitor-chart-tile');
    await expect(charts).toHaveCount(4);
    await expect(panel.locator('.monitor-canvas canvas')).toBeVisible();
    await expect(charts.nth(2)).toHaveText(/↓ [\d.]+ KiB\/s↑ [\d.]+ KiB\/s/);
    await expect(charts.nth(3)).toContainText('32.0 KiB/s');
    await expect(panel.locator('.monitor-capacity-value')).toContainText('24.0 GiB / 80.0 GiB');
    await expect(panel.getByRole('meter')).toBeVisible();
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    const heading = panel.locator('.sidebar-heading');
    const title = await heading.locator('h2').boundingBox();
    const action = await heading.locator('.session-tool').boundingBox();
    expect(action!.y).toBeGreaterThanOrEqual(title!.y + title!.height);
    await expect(heading.locator('.icon-button')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

test('monitor trends link sample readouts and expand beside or over the workspace', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/e2e/workflow.html?scene=terminal&language=en&theme=dark');

  const panel = page.getByRole('complementary', { name: 'Server monitoring' });
  const plots = panel.locator('.monitor-plot');
  const canvas = panel.locator('.monitor-canvas canvas');
  const divider = panel.locator('..').getByRole('separator', { name: 'Monitoring panel width' });
  await expect(canvas).toBeVisible();
  await expect(plots).toHaveCount(4);
  const cursor = panel.locator('.monitor-cursor-time time');
  const values = panel.locator('.monitor-chart-heading');
  const currentCPU = await values.nth(0).innerText();
  const currentNetwork = await values.nth(2).innerText();
  const plot = (await plots.first().boundingBox())!;
  const x = plot.x + 56 + (plot.width - 73) * 0.65;
  const y = plot.y + 18;
  await page.mouse.move(x, y);
  await expect(cursor).toBeVisible();
  await expect(values.nth(0)).not.toHaveText(currentCPU);
  await expect(values.nth(2)).not.toHaveText(currentNetwork);
  const time = await cursor.getAttribute('datetime');
  await page.mouse.click(x, y);
  const live = panel.getByRole('button', { name: 'Live' });
  await expect(live).toHaveAttribute('aria-pressed', 'false');
  await live.press('ArrowLeft');
  await expect(cursor).not.toHaveAttribute('datetime', time!);
  const lockedTime = await cursor.getAttribute('datetime');

  await divider.press('End');
  await expect
    .poll(async () => (await plots.nth(0).boundingBox())!.y - (await plots.nth(1).boundingBox())!.y)
    .toBe(0);
  const expand = panel.getByRole('button', { name: 'Expand CPU trend' });
  await expand.click();
  await expect(plots).toHaveCount(1);
  await expect(cursor).toHaveAttribute('datetime', lockedTime!);
  const center = page.locator('.ssh-center');
  const terminal = page.locator('.xterm');
  const previousTerminal = await terminal.elementHandle();
  const back = panel.getByRole('button', { name: 'Back to overview' });
  await expect(back).toBeFocused();
  expect((await center.boundingBox())!.x + (await center.boundingBox())!.width).toBeLessThanOrEqual(
    (await panel.boundingBox())!.x,
  );

  await page.setViewportSize({ width: 760, height: 650 });
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(680);
  await back.click();
  await expect(expand).toBeFocused();
  await expect(plots).toHaveCount(4);
  expect(
    await terminal.evaluate((element, original) => element === original, previousTerminal),
  ).toBe(true);
  await live.press('Escape');
  await expect(live).toHaveAttribute('aria-pressed', 'true');
  await expect(cursor).toHaveCount(0);
  await panel.getByText('3 min', { exact: true }).click();
  await expect(panel.getByRole('radio', { name: '3 min' })).toBeChecked();
  await panel.getByRole('button', { name: 'Expand Disk I/O trend' }).click();
  await expect(plots).toHaveCount(1);
  const detail = (await panel.locator('.monitor-canvas').boundingBox())!;
  const handleX = detail.x + 56;
  const handleY = detail.y + detail.height - 14;
  await page.mouse.move(handleX, handleY);
  await page.mouse.down();
  await page.mouse.move(handleX + detail.width * 0.3, handleY, { steps: 6 });
  await page.mouse.up();
  await expect(live).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(detail.x + detail.width * 0.75, detail.y + detail.height / 2);
  await expect(cursor).toBeVisible();
  expect(errors).toEqual([]);
});

test('monitor keeps locked readings and history through live updates and collection failure', async ({
  page,
}) => {
  const subscriptions: number[] = [];
  await page.route('**/wails/runtime*', (route) => {
    const method = route.request().postDataJSON()?.args?.methodID;
    if (method === 510329004 || method === 86316371) subscriptions.push(method);
    return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
  });
  await page.goto('/e2e/workflow.html?monitor=runtime');
  const panel = page.getByRole('complementary', { name: 'Server monitoring' });
  const cpu = panel.getByRole('region', { name: 'CPU', exact: true });
  const canvas = panel.locator('.monitor-canvas canvas');
  const live = panel.getByRole('button', { name: 'Live' });
  await expect.poll(() => subscriptions).toEqual([510329004]);

  const started = Date.now() - 8000;
  async function emit(cpu: number | null, offset: number, error = '') {
    await page.evaluate(
      (update) =>
        Reflect.get(window, '_wails').dispatchWailsEvent({
          name: 'monitor:sample',
          data: update,
        }),
      {
        id: 'fixture',
        sample: error
          ? null
          : {
              ...demoSamples[0],
              cpu,
              time: new Date(started + offset).toISOString(),
            },
        error,
      },
    );
  }

  await emit(null, 0);
  await expect(cpu).toContainText('—');
  await emit(0, 3000);
  await expect(cpu).toContainText('0.0%');
  await live.press('Enter');
  await emit(73, 6000);
  await expect(cpu).toContainText('0.0%');
  await live.press('Escape');
  await expect(cpu).toContainText('73.0%');
  await emit(null, 0, 'Collection timed out');
  await expect(panel.getByRole('alert')).toContainText('Monitoring collection failed');
  await expect(canvas).toBeVisible();
  await expect(cpu).toContainText('—');
  await live.press('ArrowLeft');
  await expect(cpu).toContainText('73.0%');

  await panel.getByRole('button', { name: 'Collapse monitoring panel' }).click();
  await expect.poll(() => subscriptions).toEqual([510329004, 86316371]);
  await expect(canvas).toHaveCount(0);
});

async function fileWorkspace(page: Page) {
  const calls: { method: number; args: unknown[] }[] = [];
  await page.route('**/wails/runtime*', async (route) => {
    const body = route.request().postDataJSON();
    const method = body?.args?.methodID;
    const args = body?.args?.args || [];
    let value: unknown = null;
    if (body?.object === 0) calls.push({ method, args });
    if (method === 2404688278) {
      const directory = args[1] || (args[0] ? '/remote' : '/local');
      value = {
        path: directory,
        parent: '/',
        truncated: false,
        entries: [
          {
            name: 'config',
            path: directory + '/config',
            directory: true,
            symlink: false,
            mode: 'drwxr-xr-x',
            size: 0,
            modified: 1700000000000,
          },
          {
            name: 'release.conf',
            path: directory + '/release.conf',
            directory: false,
            symlink: false,
            mode: '-rw-r--r--',
            size: 2048,
            modified: 1700000000000,
          },
        ],
      };
    } else if (method === 1375116584)
      value = {
        id: 'preview-1',
        direction: 'upload',
        local: args[1],
        remote: args[3],
        entries: [{ path: 'release.conf', state: 'new', directory: false, size: 2048 }],
      };
    else if (method === 1166658499)
      value = {
        id: 'transfer-1',
        workspace: 'host-a',
        name: 'release.conf',
        state: 'running',
        direction: 'upload',
        total: 2048,
        completed: 0,
      };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(value),
    });
  });
  await page.goto('/e2e/workflow.html');
  await page.getByRole('button', { name: 'Files workspace', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Left location' })
      .getByRole('checkbox', { name: 'Select release.conf' }),
  ).toBeVisible();
  return calls;
}

async function sshWorkflow(
  page: Page,
  language = 'en',
  autoForward = false,
  compactSSH = false,
  showFiles = true,
  assistantTurns?: unknown[],
  approval = false,
) {
  const calls: { method: number; args: unknown[] }[] = [];
  const forwards: unknown[] = [];
  const inputs: string[] = [];
  const sockets: { send(data: Buffer): void; id: string; terminal: boolean }[] = [];
  let terminalNumber = 1;
  await page.routeWebSocket('**/ssh-fixture/*', (socket) => {
    const entry = {
      send: (data: Buffer) => socket.send(data),
      id: '',
      terminal: socket.url().endsWith('/terminal'),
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
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(
    `/e2e/workflow.html?scene=ssh&language=${language}&theme=${autoForward && language === 'zh-CN' ? 'dark' : 'light'}&compactSSH=${compactSSH}`,
  );
  if (showFiles) {
    await page.locator('.ssh-toolbar [data-workspace-tool="files"]').click();
    await page
      .locator('.file-panel')
      .getByRole('button', {
        name: language === 'zh-CN' ? '目录列表' : 'Directory list',
        exact: true,
      })
      .click();
    await expect(page.locator('.file-panel [data-tree-path="/config"]')).toBeVisible();
  }
  await expect.poll(() => sockets.length).toBe(2);
  return {
    calls,
    inputs,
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

async function openAssistant(page: Page, language = 'en') {
  const turns: unknown[] = [];
  await sshWorkflow(page, language, false, false, false, turns);
  await page.locator('[data-workspace-tool="ai"]').click();
  await expect(page.locator('.ai-panel')).toBeVisible();
  return turns;
}

test('assistant restores a pending approval in a narrow panel without executing it', async ({
  page,
}) => {
  const turns: unknown[] = [];
  const { calls } = await sshWorkflow(page, 'en', false, false, false, turns, true);
  await page.setViewportSize({ width: 750, height: 620 });
  const button = page.locator('[data-workspace-tool="ai"]');
  await button.click();
  await expect(page.getByRole('button', { name: 'Approve execution' })).toBeVisible();
  await page.getByRole('button', { name: 'Collapse AI assistant' }).click();
  await button.click();
  await expect(page.locator('.ai-script')).toHaveText('pwd');
  await expect(page.getByRole('button', { name: 'Deny' })).toBeVisible();
  expect(await page.locator('.ai-panel').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  expect(calls.some((call) => call.method === 1643667531)).toBe(false);
  expect(turns).toEqual([]);
});

test('assistant searches and previews skills and disambiguates template names', async ({
  page,
}) => {
  const turns = await openAssistant(page);
  const input = page.locator('.ai-composer textarea');
  await input.fill('Check the site');
  await page.getByRole('button', { name: 'Browse skills' }).click();
  await expect(page.getByRole('option', { name: /logs/ })).toBeVisible();
  await input.pressSequentially('upstream');
  await page.getByRole('option', { name: /nginx/ }).click();
  await expect(input).toHaveValue('/skill:nginx Check the site');
  await page.locator('.ai-selected-skill summary').click();
  await expect(page.getByText('Review listener settings')).toBeVisible();
  expect(turns).toEqual([]);
  await input.press('Enter');
  await expect.poll(() => turns.length).toBe(1);
  expect(turns[0]).toMatchObject({ text: '/skill:nginx Check the site' });
  await input.fill('/prompt:mod');
  await input.press('Tab');
  await expect(input).toHaveValue('/prompt:model ');
  await input.fill('/skills log');
  await input.press('Enter');
  await expect(input).toHaveValue('/skill:logs ');
  await input.fill('/skill:ng');
  await input.press('Enter');
  await expect(input).toHaveValue('/skill:nginx ');
});

test('assistant completes commands and attaches a file without submitting the draft', async ({
  page,
}) => {
  const turns = await openAssistant(page);
  const input = page.locator('.ai-composer textarea');
  await input.fill('/mod');
  await input.press('Tab');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: /mini.*Model profile/ })).toBeVisible();
  await input.fill('/mode ask');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: /Ask Tool permissions/ })).toBeVisible();
  await input.fill('Review @file_read');
  await input.press('Enter');
  await expect(input).toHaveValue('Review ');
  const path = page.getByRole('textbox', { name: 'path', exact: true });
  await path.fill('/etc/example.conf');
  await path.press('Enter');
  await expect(page.locator('.ai-pending-reference')).toHaveCount(1);
  expect(turns).toEqual([]);
  await input.press('Enter');
  await expect.poll(() => turns.length).toBe(1);
  expect(turns[0]).toMatchObject({
    text: 'Review ',
    mode: 'ask',
    references: [{ text: '{"path":"/etc/example.conf"}' }],
  });
});

test('assistant separates the summary and timed tools from the reply', async ({ page }) => {
  await openAssistant(page, 'zh-CN');
  await expect(page.getByText('Checked the service state.')).toBeHidden();
  await page.getByText('思考摘要').click();
  await expect(page.getByText('Checked the service state.')).toBeVisible();
  await expect(page.getByRole('group', { name: '工具调用时间线' }).locator('details')).toHaveCount(
    2,
  );
  await expect(page.getByText('0.42 秒')).toBeVisible();
  await expect(page.getByText('模型用时 1.32 秒')).toBeVisible();
  await expect(page.getByText('No active listeners were reported.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('assistant.png') });
});

test('assistant applies the chosen profile and effort to the next turn', async ({ page }) => {
  const turns = await openAssistant(page);
  await page.getByRole('button', { name: /Model profile/ }).click();
  await page.getByRole('option', { name: /alternate/ }).click();
  await expect(page.getByRole('button', { name: /Reasoning effort/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Model profile/ }).click();
  await page.getByRole('option', { name: /mini/ }).click();
  await page.getByRole('button', { name: /Reasoning effort/ }).click();
  await page.getByRole('option', { name: 'High' }).click();
  const input = page.getByRole('textbox', { name: 'Question to send to AI' });
  await input.fill('Explain');
  await input.press('Enter');
  await expect.poll(() => turns.length).toBe(1);
  expect(turns[0]).toMatchObject({ profile: 'small', effort: 'high', workspace: 'host-a' });
  await expect(page.getByRole('button', { name: /Auto effort/ })).toBeVisible();
});

test('the unconfigured SSH assistant opens settings directly from the toolbar', async ({
  page,
}) => {
  await sshWorkflow(page);
  await page.getByRole('button', { name: 'AI assistant', exact: true }).click();
  await expect(page).toHaveURL(/scene=agent-settings/);
});

test('an SSH file opens as a tab and closing it returns keyboard input to the originating terminal', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  await page.getByRole('button', { name: 'New terminal in Main pane', exact: true }).click();
  const terminal = page.locator('[data-tab-id="host-a-terminal-2"] .xterm');
  await expect(terminal).toBeVisible();
  const instance = await terminal.elementHandle();
  await page.locator('[data-tree-path="/release.conf"] .file-name').dblclick();
  await expect(page.locator('.cm-content:visible')).toContainText('original file');
  await expect(page.locator('.pane-tabs:visible')).toHaveCount(1);
  await expect(terminal).toBeHidden();
  await page.getByRole('button', { name: 'Close File release.conf', exact: true }).click();
  await expect(terminal.locator('.xterm-helper-textarea')).toBeFocused();
  expect(await terminal.evaluate((element, original) => element === original, instance)).toBe(true);
  await page.keyboard.type('pwd');
  await expect.poll(() => ssh.inputs.join('')).toContain('pwd');
});

test('single-click previews replace clean tabs and keep pinned or edited files', async ({
  page,
}) => {
  await sshWorkflow(page);
  const preview = (path: string) => page.locator(`[data-tree-path="${path}"] .file-name`).click();
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  const editor = page.locator('.cm-content:visible');
  await page.getByRole('button', { name: 'File view options', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Preview files on single click' }).click();
  await preview('/release.conf');
  await expect(editor).toContainText('original file');
  await preview('/config');
  await preview('/config/release.conf');
  await expect(tab('/release.conf')).toHaveCount(0);
  await expect(tab('/config/release.conf')).toBeVisible();
  await page.getByRole('button', { name: 'Pin tab release.conf' }).click();
  await expect(page.locator('.pane-tabs [role="tab"]').first()).toHaveAccessibleName(
    '/config/release.conf',
  );
  await preview('/release.conf');
  await expect(editor).toContainText('original file');
  await editor.click();
  await page.keyboard.type('keep ');
  await preview('/subdir');
  await preview('/subdir/release.conf');
  await expect(tab('/subdir/release.conf')).toBeVisible();
  await expect(tab('/config/release.conf')).toBeVisible();
  await tab('/release.conf').click();
  await expect(editor).toContainText('keep ');
});

test('pairing keeps the recent SSH terminal and unsaved file side by side', async ({ page }) => {
  const ssh = await sshWorkflow(page);
  const toolbar = page.locator('.ssh-toolbar');
  await toolbar.getByRole('button', { name: 'New terminal in Main pane' }).click();
  const terminal = page.locator('[data-tab-id="host-a-terminal-2"] .xterm');
  await expect(terminal).toBeVisible();
  const instance = await terminal.elementHandle();
  await page.locator('[data-tree-path="/release.conf"] .file-name').dblclick();
  const editor = page.locator('.cm-content:visible');
  await editor.click();
  await page.keyboard.type('draft ');
  const calls = ssh.calls.filter((call) => call.method === 272076810).length;
  await toolbar.getByRole('button', { name: 'Show terminal and file side by side' }).click();
  await expect(editor).toContainText('draft ');
  await expect(terminal).toBeVisible();
  expect(await terminal.evaluate((element, original) => element === original, instance)).toBe(true);
  expect((await terminal.boundingBox())!.x).toBeLessThan((await editor.boundingBox())!.x);
  expect(ssh.calls.filter((call) => call.method === 272076810)).toHaveLength(calls);
});

test('explicit SSH pane layouts preserve the editor and live terminal', async ({ page }) => {
  await sshWorkflow(page);
  await page.locator('[data-tree-path="/release.conf"] .file-name').dblclick();
  await page.getByRole('button', { name: 'Pane layout', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Top and bottom panes', exact: true }).click();
  const editor = page.locator('.cm-editor:visible');
  await expect(editor).toBeVisible();
  const instance = await editor.elementHandle();
  const terminal = page.locator('.terminal-tab:visible .xterm');
  const terminalInstance = await terminal.elementHandle();
  const editorBounds = await editor.boundingBox();
  const terminalBounds = await terminal.boundingBox();
  expect(terminalBounds!.y).toBeGreaterThan(editorBounds!.y + editorBounds!.height);
  await editor.locator('.cm-content').click();
  await page.keyboard.type('unsaved ');
  await page.getByRole('button', { name: 'Pane layout', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Side by side panes', exact: true }).click();
  expect(await editor.evaluate((element, original) => element === original, instance)).toBe(true);
  expect(
    await terminal.evaluate((element, original) => element === original, terminalInstance),
  ).toBe(true);
  await expect(editor.locator('.cm-content')).toContainText('unsaved');
  await page.getByRole('button', { name: 'Pane layout', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Top and bottom panes', exact: true }).click();
  await expect(page.getByRole('separator', { name: 'Split pane ratio' })).toHaveAttribute(
    'aria-orientation',
    'horizontal',
  );
  await page.screenshot({ path: test.info().outputPath('ssh-stacked-workspace.png') });
});

test('panel presets change the SSH docks without replacing the active terminal', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sshWorkflow(page, 'en', false, false, false);
  const terminal = page.locator('.terminal-tab:visible .xterm');
  const original = await terminal.elementHandle();
  for (const [preset, files, monitoring] of [
    ['Development · Files', true, false],
    ['Operations · Monitoring', false, true],
    ['Diagnostics · Files and monitoring', true, true],
  ] as const) {
    await page.getByRole('button', { name: 'Pane layout', exact: true }).click();
    await page.getByRole('menuitem', { name: preset, exact: true }).click();
    await expect(page.locator('.file-dock')).toBeVisible({ visible: files });
    await expect(page.locator('.monitor-dock')).toBeVisible({ visible: monitoring });
    expect(await terminal.evaluate((node, before) => node === before, original)).toBe(true);
  }
  const divider = page.getByRole('separator', { name: 'File panel width' });
  await divider.press('ArrowRight');
  const width = await divider.getAttribute('aria-valuenow');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('termquay.layout.files-width')))
    .toBe(width);
});

test('compact SSH starts with a wide terminal and supports docking and splitting', async ({
  page,
}) => {
  await sshWorkflow(page, 'en', false, true, false);
  const terminal = page.locator('.terminal-tab:visible .xterm');
  await expect(terminal).toBeVisible();
  const original = await terminal.elementHandle();
  await page.setViewportSize({ width: 1280, height: 820 });
  await expect(page.locator('.file-dock')).toBeHidden();
  await expect(page.locator('.monitor-dock')).toBeHidden();
  expect((await terminal.boundingBox())!.width).toBeGreaterThan(1150);
  await page.getByRole('button', { name: 'Files', exact: true }).click();
  await page.getByRole('button', { name: 'Monitoring', exact: true }).click();
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const files = await page.locator('.file-dock').boundingBox();
    const monitor = await page.locator('.monitor-dock').boundingBox();
    const content = await terminal.boundingBox();
    expect(files!.x + files!.width).toBeLessThan(content!.x);
    expect(content!.x + content!.width).toBeLessThan(monitor!.x);
  }
  await page.screenshot({ path: test.info().outputPath('compact-ssh-workspace.png') });
  await page.setViewportSize({ width: 1080, height: 900 });
  await expect(page.locator('.file-dock')).toBeHidden();
  await expect(page.locator('.monitor-dock')).toBeVisible();
  expect((await terminal.boundingBox())!.width).toBeGreaterThan(700);
  expect((await terminal.boundingBox())!.width).toBeLessThanOrEqual(1080 - 260);
  await page.getByRole('button', { name: 'Files', exact: true }).click();
  await expect(page.locator('.file-dock')).toBeVisible();
  await expect(page.locator('.monitor-dock')).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.monitor-dock')).toBeVisible();
  await page.getByRole('button', { name: 'Split right', exact: true }).click();
  await expect(terminal).toHaveCount(2);
  await expect(page.getByRole('separator', { name: 'Split pane ratio' })).toHaveAttribute(
    'aria-orientation',
    'vertical',
  );
  expect(await terminal.first().evaluate((element, handle) => element === handle, original)).toBe(
    true,
  );
  await page.setViewportSize({ width: 920, height: 900 });
  await expect(page.locator('.monitor-dock')).toBeHidden();
  const monitoring = page.getByRole('button', { name: 'Monitoring', exact: true });
  const input = terminal.first().locator('.xterm-helper-textarea');
  await input.focus();
  await monitoring.click();
  await expect(page.locator('.monitor-dock')).toBeVisible();
  await expect(page.locator('.ssh-center')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.monitor-dock')).toBeFocused();
  await expect(page.locator('.ssh-center')).toHaveAttribute('inert', '');
  expect((await page.locator('.monitor-dock').boundingBox())!.width).toBeGreaterThan(900);
  await page.keyboard.press('Escape');
  await expect(page.locator('.monitor-dock')).toBeHidden();
  await expect(input).toBeFocused();
  await monitoring.click();
  await page.getByRole('button', { name: 'Back to Terminal 1', exact: true }).click();
  await expect(input).toBeFocused();
  expect(await terminal.first().evaluate((element, handle) => element === handle, original)).toBe(
    true,
  );
});

test('activating an editor toolbar keeps focus on the chosen control', async ({ page }) => {
  await sshWorkflow(page);
  await page.locator('[data-tree-path="/release.conf"] .file-name').dblclick();
  await page.getByRole('button', { name: 'Pane layout', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Top and bottom panes', exact: true }).click();
  const editor = page.locator('.cm-editor:visible');
  await expect(editor).toBeVisible();
  const terminal = page.locator('.terminal-tab:visible .xterm-helper-textarea');
  await terminal.focus();
  const history = page.getByRole('button', { name: 'History and validation', exact: true });
  await history.focus();
  await expect(history).toBeFocused();
  await editor.locator('.cm-content').focus();
  await page.getByRole('button', { name: 'Quick input', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Command draft', exact: true })).toBeFocused();
});

test('SSH layouts keep an editor and two independent terminals alive', async ({ page }) => {
  await sshWorkflow(page, 'en', false, true);
  await page.locator('[data-tree-path="/release.conf"] .file-name').dblclick();
  const editor = page.locator('.cm-content:visible');
  await expect(editor).toContainText('original file');
  const firstTerminal = page.locator('[data-tab-id="host-a"] .xterm');
  const originalTerminal = await firstTerminal.elementHandle();
  const originalEditor = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type('draft ');
  const paneLayout = page.getByRole('button', { name: 'Pane layout', exact: true });
  await paneLayout.click();
  await page.getByRole('menuitem', { name: 'Top and bottom panes', exact: true }).click();
  await page.getByRole('button', { name: 'Split right', exact: true }).click();
  const secondTerminal = page.locator('[data-tab-id="host-a-terminal-2"] .xterm');
  await expect(secondTerminal).toBeVisible();
  const [fileBounds, firstBounds, secondBounds] = await Promise.all([
    editor.boundingBox(),
    firstTerminal.boundingBox(),
    secondTerminal.boundingBox(),
  ]);
  expect(fileBounds!.y + fileBounds!.height).toBeLessThan(firstBounds!.y);
  expect(firstBounds!.x + firstBounds!.width).toBeLessThan(secondBounds!.x);
  expect(firstBounds!.y).toBe(secondBounds!.y);
  await expect(page.getByRole('separator', { name: 'Split column ratio' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('ssh-editor-and-terminals.png') });
  await paneLayout.click();
  await page.getByRole('menuitem', { name: 'Four-pane grid', exact: true }).click();
  await expect(page.locator('.pane-tabs:visible')).toHaveCount(4);
  await expect(editor).toContainText('draft ');
  expect(await editor.evaluate((element, handle) => element === handle, originalEditor)).toBe(true);
  expect(
    await firstTerminal.evaluate((element, handle) => element === handle, originalTerminal),
  ).toBe(true);
  await page.getByRole('button', { name: 'New terminal in pane 4', exact: true }).click();
  await expect(page.locator('[data-tab-id="host-a-terminal-3"] .xterm')).toBeVisible();
  await paneLayout.click();
  await page.getByRole('menuitem', { name: 'Merge panes', exact: true }).click();
  await expect(page.locator('.pane-tabs:visible')).toHaveCount(1);
  await page.getByRole('tab', { name: '/release.conf', exact: true }).click();
  await expect(editor).toContainText('draft ');
});

test('file refresh keeps the selected directory and reads its branch without reading root', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  const directory = page.locator('[data-tree-path="/config"]');
  await directory.locator('.file-name').click();
  await expect(page.getByRole('textbox', { name: 'Remote directory', exact: true })).toHaveValue(
    '/config',
  );
  await expect(directory).toHaveAttribute('aria-selected', 'true');
  const rootReads = ssh.calls.filter(
    (call) => call.method === 504709045 && (!call.args[1] || call.args[1] === '/'),
  ).length;
  const targetReads = () =>
    ssh.calls.filter((call) => call.method === 504709045 && call.args[1] === '/config').length;
  await expect.poll(targetReads).toBe(1);
  await directory.focus();
  await page.keyboard.press('F5');
  await expect.poll(targetReads).toBe(2);
  await expect(directory).toHaveAttribute('aria-selected', 'true');
  await directory.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Refresh directory', exact: true }).click();
  await expect.poll(targetReads).toBe(3);
  expect(
    ssh.calls.filter((call) => call.method === 504709045 && (!call.args[1] || call.args[1] === '/'))
      .length,
  ).toBe(rootReads);
});

test('directory following is explicit, pauses when disabled and rejects another host', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  const follow = page.getByRole('button', { name: 'Follow terminal directory', exact: true });
  const cwd = page.locator('.terminal-view .session-status .file-path');
  const path = page.getByRole('textbox', { name: 'Remote directory', exact: true });
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  ssh.directory('/config');
  await expect(cwd).toHaveText('/config');
  await expect(path).toHaveValue('/');
  await follow.click();
  await expect(path).toHaveValue('/config');
  await follow.click();
  ssh.directory('/config/subdir');
  await expect(cwd).toHaveText('/config/subdir');
  await expect(path).toHaveValue('/config');
  await follow.click();
  await expect(path).toHaveValue('/config/subdir');
  ssh.directory('/other-host', 'other.example.invalid');
  await expect(cwd).toHaveText('/other-host');
  await expect(path).toHaveValue('/config/subdir');
  expect(
    ssh.calls
      .filter((call) => call.method === 504709045)
      .some((call) => call.args[1] === '/other-host'),
  ).toBe(false);
});

test('directory setup uses one preview, waits for Enter and follows only confirmed reports', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  await page.getByRole('button', { name: 'Follow terminal directory', exact: true }).click();
  const status = page.locator('.file-follow-status');
  await expect(status).toContainText('Waiting for terminal directory');
  await status.getByRole('button', { name: 'Enable directory reporting', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Enable directory reporting', exact: true });
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  await expect(dialog.locator('details')).not.toHaveAttribute('open');
  await dialog.locator('summary').click();
  const script = await dialog.locator('pre').innerText();
  expect(script).not.toContain('bind -x');
  expect(script).not.toContain('__termquay_record');
  expect(script).not.toContain('133;');
  expect(script).not.toMatch(/[\r\n]$/);
  await dialog.getByRole('button', { name: 'Insert into terminal', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(status).toContainText('Waiting for execution');
  await expect
    .poll(() => ssh.inputs.join(''))
    .toBe(`\x1b[200~${script.replace(/\n/g, '\r')}\x1b[201~`);
  const input = page.locator('.xterm-helper-textarea');
  await expect(input).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status).toContainText('Waiting for terminal directory');
  ssh.directory('/config/subdir');
  await expect(status).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Remote directory', exact: true })).toHaveValue(
    '/config/subdir',
  );
});

test('directory setup errors require the current token and allow retry after execution or cancellation', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  await page.getByRole('button', { name: 'Follow terminal directory', exact: true }).click();
  const enable = page.getByRole('button', { name: 'Enable directory reporting', exact: true });
  await enable.click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Bash Shell', exact: true }).click();
  await page.getByRole('option', { name: 'Zsh', exact: true }).click();
  const script = (await dialog.locator('pre').textContent()) || '';
  const token = /termquay;([a-f0-9]{64});E/.exec(script)![1];
  await dialog.getByRole('button', { name: 'Insert into terminal', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused();
  await expect(page.locator('.file-follow-status')).toContainText('Waiting for execution');
  ssh.send(
    `\x1b]777;termquay;${'0'.repeat(64)};E;Shell type mismatch;terminal:completionShellMismatch\x07`,
  );
  await expect(page.locator('.file-follow-status')).toContainText('Waiting for execution');
  await page.keyboard.press('Enter');
  ssh.send(`\x1b]777;termquay;${token};E;Shell type mismatch;terminal:completionShellMismatch\x07`);
  await expect(page.locator('.terminal-view')).toContainText('Current shell does not match');
  await expect(enable).toBeVisible();
  await enable.click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Insert into terminal', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+c');
  await expect.poll(() => ssh.inputs.join('').endsWith('\x03')).toBe(true);
  await expect(enable).toBeVisible();
});

test('selected remote files open in transfers without replacing the other location', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  const follow = page.getByRole('button', { name: 'Follow terminal directory', exact: true });
  ssh.directory('/config');
  await expect(page.locator('.terminal-view .session-status .file-path')).toHaveText('/config');
  await follow.click();
  const file = page.locator('[data-tree-path="/config/release.conf"]');
  await expect(file).toBeVisible();
  await file.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Open in file transfers', exact: true }).click();
  const right = page.getByRole('region', { name: 'Right location' });
  const left = page.getByRole('region', { name: 'Left location' });
  await expect(right.getByRole('textbox', { name: 'Directory path' })).toHaveValue('/config');
  await expect(right.getByRole('checkbox', { name: 'Select release.conf' })).toBeChecked();
  await left.getByRole('textbox', { name: 'Directory path' }).fill('/local/destination');
  await left.getByRole('button', { name: 'Open / Refresh' }).click();
  await page.getByRole('button', { name: 'Back to SSH', exact: true }).click();
  await expect(page.locator('.file-panel')).toBeVisible();
  ssh.directory('/config/subdir');
  await expect(page.getByRole('textbox', { name: 'Remote directory', exact: true })).toHaveValue(
    '/config/subdir',
  );
  await page.getByRole('button', { name: 'More workspace tools' }).click();
  await page.getByRole('button', { name: 'Pin File transfers to toolbar' }).click();
  await page.keyboard.press('Escape');
  await page
    .locator('.ssh-toolbar')
    .getByRole('button', { name: 'File transfers', exact: true })
    .click();
  await expect(right.getByRole('textbox', { name: 'Directory path' })).toHaveValue(
    '/config/subdir',
  );
  await expect(left.getByRole('textbox', { name: 'Directory path' })).toHaveValue(
    '/local/destination',
  );
  await right.getByRole('checkbox', { name: 'Select release.conf' }).check();
  await page.getByRole('button', { name: /Preview right → left/i }).click();
  await expect.poll(() => ssh.calls.filter((call) => call.method === 1375116584).length).toBe(1);
  expect(ssh.calls.find((call) => call.method === 1375116584)?.args.slice(0, 5)).toEqual([
    'host-a',
    '/config/subdir',
    '',
    '/local/destination',
    ['release.conf'],
  ]);
});

test('directory readiness belongs to the active terminal and SSH instance', async ({ page }) => {
  const ssh = await sshWorkflow(page);
  const follow = page.getByRole('button', { name: 'Follow terminal directory', exact: true });
  await follow.click();
  ssh.directory('/config', 'app.example.invalid', 'host-a');
  await expect(page.locator('.file-follow-status')).toHaveCount(0);
  await page.getByRole('button', { name: 'New terminal in Main pane', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Terminal 2', exact: true })).toBeVisible();
  await expect(page.locator('.file-follow-status')).toContainText('Waiting for terminal directory');
  ssh.directory('/config/subdir', 'app.example.invalid', 'host-a');
  await expect(page.locator('.file-follow-status')).toContainText('Waiting for terminal directory');
  await expect(page.getByRole('textbox', { name: 'Remote directory', exact: true })).toHaveValue(
    '/config',
  );
  await page.getByRole('tab', { name: 'Terminal 1', exact: true }).click();
  await expect(page.locator('.file-follow-status')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Remote directory', exact: true })).toHaveValue(
    '/config/subdir',
  );
  await page.getByRole('button', { name: 'Disconnect SSH', exact: true }).click();
  await expect(page.locator('.file-follow-status')).toContainText('Select a connected terminal');
  await expect(
    page.getByRole('button', { name: 'Enable directory reporting', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Reconnect SSH', exact: true }).click();
  await expect(page.locator('.file-follow-status')).toContainText('Waiting for terminal directory');
  ssh.directory('/config', 'app.example.invalid', 'host-a');
  await expect(page.locator('.file-follow-status')).toContainText('Waiting for terminal directory');
  ssh.directory('/config', 'app.example.invalid', 'host-a-next');
  await expect(page.locator('.file-follow-status')).toHaveCount(0);
});

test('directory list reuses the file panel and browsing pauses terminal following', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  const files = page.locator('.file-panel');
  const path = files.getByRole('textbox', { name: 'Remote directory', exact: true });
  const follow = files.getByRole('button', { name: 'Follow terminal directory', exact: true });
  const mode = files.getByRole('button', { name: 'Directory list', exact: true });
  await follow.click();
  ssh.directory('/config');
  await expect(path).toHaveValue('/config');
  const reads = ssh.calls.filter((call) => call.method === 504709045).length;
  await mode.click();
  const list = files.getByRole('list', { name: 'Directory list' });
  const configFile = list.getByRole('listitem', { name: 'release.conf', exact: true });
  await expect(configFile).toContainText('2,048');
  await expect(list.locator('[data-tree-path="/release.conf"]')).toHaveCount(0);
  expect(ssh.calls.filter((call) => call.method === 504709045)).toHaveLength(reads);
  const subdirectory = list.getByRole('listitem', { name: 'subdir', exact: true });
  await subdirectory.getByRole('button', { name: 'subdir', exact: true }).click();
  await expect(path).toHaveValue('/config');
  await subdirectory.getByRole('button', { name: 'subdir', exact: true }).dblclick();
  await expect(path).toHaveValue('/config/subdir');
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  await list.getByRole('button', { name: 'release.conf', exact: true }).dblclick();
  await expect(page.locator('.cm-content')).toContainText('original file');
  await mode.click();
  await expect(files.getByRole('tree')).toBeVisible();
  await expect(path).toHaveValue('/config/subdir');
  await expect(page.locator('.cm-content')).toContainText('original file');
});

test('typing a path opens its directory and reveals it when switching to the tree', async ({
  page,
}) => {
  await sshWorkflow(page, 'en', false, false, false);
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.getByRole('button', { name: 'Files', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Remote files' });
  const list = panel.getByRole('list', { name: 'Directory list' });
  const path = panel.getByRole('textbox', { name: 'Remote directory' });
  const target = '/subdir/subdir/subdir/subdir';
  await expect(list.getByRole('listitem', { name: 'release.conf', exact: true })).toBeVisible();
  await path.fill(target);
  await path.press('Enter');
  await expect(path).toHaveValue(target);
  await expect(list.locator(`[data-tree-path="${target}/release.conf"]`)).toBeVisible();
  await panel.getByRole('button', { name: 'Directory list', exact: true }).click();
  const row = panel.getByRole('tree').locator(`[data-tree-path="${target}"]`);
  await expect(row).toBeInViewport({ ratio: 0.9 });
  await path.fill('/discard-this');
  await path.press('Escape');
  await expect(path).toHaveValue(target);
});

test('the SSH file tool opens at its path and keeps the selected file after editing', async ({
  page,
}) => {
  await sshWorkflow(page, 'en', false, false, false);
  await page.setViewportSize({ width: 900, height: 650 });
  const files = page.getByRole('button', { name: 'Files', exact: true });
  await files.click();
  const path = page.getByRole('textbox', { name: 'Remote directory' });
  await expect(path).toBeFocused();
  await path.press('Escape');
  await expect(path).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Terminal input' })).toBeFocused();
  await files.click();
  await expect(path).toBeFocused();
  await path.fill('/config');
  await path.press('Enter');
  const list = page.getByRole('list', { name: 'Directory list' });
  const row = list.locator('[data-tree-path="/config/release.conf"]');
  await expect(row).toBeVisible();
  await path.press('ArrowDown');
  await expect(list.getByRole('listitem', { name: 'config', exact: true })).toBeFocused();
  await page.keyboard.press('End');
  await expect(row).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-content:visible')).toContainText('original file');
  await page.getByRole('button', { name: 'Close File release.conf', exact: true }).click();
  await files.click();
  await expect(path).toBeFocused();
  await expect(path).toHaveValue('/config');
  await expect(row.getByRole('button', { name: 'release.conf', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('quick input keeps its draft with the originating terminal and previews multiline text', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  const quickInput = page.getByRole('button', { name: 'Quick input', exact: true });
  const draft = page.getByRole('textbox', { name: 'Command draft', exact: true });
  const insert = page.getByRole('button', { name: 'Insert into terminal', exact: true });
  await quickInput.click();
  await draft.fill('pwd\nwhoami');
  await page.screenshot({ path: test.info().outputPath('ssh-quick-input.png') });
  await page.keyboard.press('Escape');
  await expect(draft).toHaveCount(0);
  await page.getByRole('button', { name: 'New terminal in Main pane', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Terminal 2', exact: true })).toBeVisible();
  await quickInput.click();
  await expect(draft).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(draft).toHaveCount(0);
  await page.getByRole('tab', { name: 'Terminal 1', exact: true }).click();
  await page.getByRole('button', { name: 'Lock input', exact: true }).click();
  await quickInput.click();
  await expect(draft).toHaveValue('pwd\nwhoami');
  await expect(insert).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(draft).toHaveCount(0);
  await page.getByRole('button', { name: /unlock/i }).click();
  await quickInput.click();
  await insert.click();
  await expect(page.getByRole('dialog')).toContainText('whoami');
  expect(ssh.inputs.join('')).not.toContain('whoami');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  await quickInput.click();
  await expect(draft).toHaveValue('pwd\nwhoami');
  await draft.fill('pwd');
  await insert.click();
  await expect.poll(() => ssh.inputs.join('')).toContain('pwd');
  expect(ssh.inputs.join('')).not.toContain('\r');
  await quickInput.click();
  await expect(draft).toHaveValue('');
});

test('quick input inserts multiline drafts only with active bracketed paste and waits for Enter', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  const terminal = page.locator('.terminal-tab:visible .xterm');
  const quickInput = page.getByRole('button', { name: 'Quick input', exact: true });
  const draft = page.getByRole('textbox', { name: 'Command draft', exact: true });
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: /into terminal/ });
  const script = 'pwd\nwhoami\n';

  await quickInput.click();
  await draft.fill(script);
  await page.getByRole('button', { name: 'Insert into terminal', exact: true }).click();
  await expect(dialog).toContainText('whoami');

  // The shell can change modes after the preview opens.
  ssh.send('\x1b[?2004lPaste disabled');
  await expect(terminal).toContainText('Paste disabled');
  await confirm.click();
  await expect(dialog).toContainText('Multiline insertion requires bracketed paste');
  expect(ssh.inputs).toEqual([]);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await quickInput.click();
  await expect(draft).toHaveValue(script);

  ssh.send('\r\n\x1b[?2004hPaste enabled');
  await expect(terminal).toContainText('Paste enabled');
  await page.getByRole('button', { name: 'Insert into terminal', exact: true }).click();
  await confirm.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  const paste = '\x1b[200~pwd\rwhoami\r\x1b[201~';
  await expect.poll(() => ssh.inputs.join('')).toBe(paste);
  await expect(terminal.locator('textarea')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => ssh.inputs.join('')).toBe(`${paste}\r`);
});

test('directory setup stays compact in Chinese at narrow widths', async ({ page }) => {
  await sshWorkflow(page, 'zh-CN');
  await page.getByRole('button', { name: '跟随终端目录', exact: true }).click();
  await expect(page.locator('.file-follow-status')).toContainText('等待终端目录');
  await page.getByRole('button', { name: '启用目录上报', exact: true }).click();
  for (const width of [760, 620]) {
    await page.setViewportSize({ width, height: 650 });
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: '插入终端', exact: true })).toBeVisible();
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.screenshot({ path: test.info().outputPath('directory-reporting-zh-CN.png') });
});

test('file workspace keeps location and selection across tabs and languages, and submits the selected remote pair', async ({
  page,
}) => {
  const calls = await fileWorkspace(page);
  const left = page.getByRole('region', { name: 'Left location' });
  expect(
    await page
      .locator('.file-transfer-workspace')
      .evaluate((element) => element.getBoundingClientRect().height),
  ).toBeGreaterThan(600);
  await left.getByRole('button', { name: 'File location' }).click();
  await page.getByRole('option', { name: 'Host B', exact: true }).click();
  await left.getByRole('checkbox', { name: 'Select release.conf' }).check();
  const original = await page.locator('.file-transfer-workspace').elementHandle();
  await page.getByRole('button', { name: 'Terminal workspace', exact: true }).click();
  await page.getByRole('button', { name: 'Chinese', exact: true }).click();
  await page.getByRole('button', { name: 'Files workspace', exact: true }).click();
  expect(
    await original!.evaluate(
      (element) => element === document.querySelector('.file-transfer-workspace'),
    ),
  ).toBe(true);
  await expect(
    page.getByRole('region', { name: '左侧位置' }).getByRole('checkbox').last(),
  ).toBeChecked();
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('button', { name: /Preview left → Right/ }).click();
  expect(calls.find((call) => call.method === 1375116584)?.args).toEqual([
    'host-b',
    '/remote',
    'host-a',
    '/remote',
    ['release.conf'],
    [],
  ]);
  await page.getByRole('button', { name: 'Select all file differences' }).click();
  await page.getByRole('button', { name: 'Copy selected' }).click();
  await expect(page.getByLabel('Accepted transfer')).toHaveText('transfer-1');
  await page.getByRole('button', { name: 'Close files', exact: true }).click();
  await expect(page.getByLabel('Accepted transfer')).toHaveText('transfer-1');
  expect(calls.filter((call) => call.method === 1166658499).map((call) => call.args)).toEqual([
    ['preview-1', ['release.conf']],
  ]);
  expect(calls.some((call) => call.method === 3293823215)).toBe(false);
});

test('disconnected file locations stay explicit and never switch to the local filesystem', async ({
  page,
}) => {
  const calls = await fileWorkspace(page);
  const right = page.getByRole('region', { name: 'Right location' });
  await expect(right.getByRole('textbox', { name: 'Directory path' })).toHaveValue('/remote');
  await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
  await expect(right.getByRole('alert')).toContainText('SSH workspace disconnected');
  await expect(right.getByRole('textbox', { name: 'Directory path' })).toHaveValue('/remote');
  await expect(page.getByRole('button', { name: /Preview left → Right/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Terminal workspace', exact: true }).click();
  const before = calls.filter(
    (call) => call.method === 2404688278 && call.args[0] === 'host-a',
  ).length;
  await page.getByRole('button', { name: 'Files workspace', exact: true }).click();
  expect(
    calls.filter((call) => call.method === 2404688278 && call.args[0] === 'host-a'),
  ).toHaveLength(before);
  expect(
    calls.some(
      (call) => call.method === 2404688278 && call.args[0] === '' && call.args[1] === '/remote',
    ),
  ).toBe(false);
  await page.setViewportSize({ width: 760, height: 650 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const language of ['en', 'zh-CN']) {
  test(`forwarding uses the auxiliary panel and retains its draft and automatic tunnel (${language})`, async ({
    page,
  }) => {
    const { calls } = await sshWorkflow(page, language, true);
    const button = page.locator('.ssh-toolbar').getByRole('button', {
      name: language === 'en' ? 'Port forwarding' : '端口转发',
      exact: true,
    });
    const dock = page.locator('.tunnel-dock');
    await expect.poll(() => calls.filter((call) => call.method === 4013407056).length).toBe(1);
    await expect(dock).toBeHidden();
    await expect(button.locator('.workspace-tool-count')).toHaveText('1');
    const terminal = await page.locator('.terminal-view').first().elementHandle();
    const terminalInput = page.getByRole('textbox', {
      name: language === 'en' ? 'Terminal input' : '终端输入',
      exact: true,
    });
    await terminalInput.focus();
    const before = await page.locator('.ssh-panels').boundingBox();
    await button.click();
    await expect(dock).toBeVisible();
    await expect(dock.locator('form')).toBeHidden();
    await expect(dock.locator('.tunnel-row')).toContainText('127.0.0.1:13306');
    expect((await page.locator('.ssh-panels').boundingBox())!.height).toBe(before!.height);
    await dock
      .getByRole('button', { name: language === 'en' ? 'New' : '新建', exact: true })
      .click();
    const input = dock.getByRole('textbox', {
      name: language === 'en' ? 'Listen IP' : '监听 IP',
      exact: true,
    });
    await input.fill('127.0.0.2');
    await page.screenshot({ path: test.info().outputPath(`forwarding-wide-${language}.png`) });
    await page
      .locator('.ssh-toolbar')
      .getByRole('button', {
        name: language === 'en' ? 'Monitoring' : '监控',
        exact: true,
      })
      .click();
    await expect(dock).toBeHidden();
    await expect(page.locator('.monitor-dock')).toBeVisible();
    await button.click();
    await expect(page.locator('.monitor-dock')).toBeHidden();
    await expect(input).toHaveValue('127.0.0.2');
    await page.setViewportSize({ width: 620, height: 650 });
    await expect(dock).toBeVisible();
    await expect(input).toHaveValue('127.0.0.2');
    expect(await dock.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: test.info().outputPath(`forwarding-narrow-${language}.png`) });
    await input.press('Escape');
    await expect(dock).toBeHidden();
    await expect(terminalInput).toBeFocused();
    await button.click();
    await expect(input).toHaveValue('127.0.0.2');
    expect(await terminal!.evaluate((element) => element.isConnected)).toBe(true);
    expect(calls.filter((call) => call.method === 4013407056)).toHaveLength(1);
    expect(calls.filter((call) => call.method === 3780901500)).toHaveLength(0);
  });
}

test('forwarding route follows local, remote and dynamic form values without starting a tunnel', async ({
  page,
}) => {
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.goto('/e2e/workflow.html');
  await page.getByRole('button', { name: 'Port forwarding', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.locator('.tunnel-route-details summary').click();
  const route = page.getByRole('list', { name: 'Forwarding route' });
  await expect(route).toContainText('This computer');
  await page.getByRole('spinbutton', { name: 'Listen port', exact: true }).fill('13306');
  await page
    .getByRole('spinbutton', { name: 'Forward destination port', exact: true })
    .fill('3306');
  await expect(route).toContainText('127.0.0.1:13306');
  await expect(route).toContainText('127.0.0.1:3306');
  await expect(route).toContainText('Destination reached by SSH host');
  await page.getByRole('button', { name: 'Forwarding type' }).click();
  await page.getByRole('option', { name: 'Remote', exact: true }).click();
  await expect(route.locator('li').first()).toContainText('SSH host');
  await expect(route).toContainText('Destination reached by this computer');
  await page.getByRole('button', { name: 'Forwarding type' }).click();
  await page.getByRole('option', { name: 'Dynamic SOCKS5', exact: true }).click();
  await expect(route).toContainText('Requested by SOCKS5 client');
  await expect(page.getByRole('spinbutton', { name: 'Forward destination port' })).toHaveCount(0);
  await page.setViewportSize({ width: 620, height: 650 });
  await page.getByRole('button', { name: 'Chinese', exact: true }).click();
  await expect(page.getByRole('list', { name: '转发路径' })).toContainText('由 SOCKS5 客户端指定');
  expect(
    await page
      .locator('.tunnel-panel')
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
});

test('the file tool owns its task view while transfers survive closing the tool', async ({
  page,
}) => {
  const calls: number[] = [];
  await page.route('**/wails/runtime*', async (route) => {
    const body = route.request().postDataJSON();
    const method = body?.args?.methodID;
    calls.push(method);
    const args = body?.args?.args || [];
    let value: unknown = null;
    if (method === 3198086081) value = { groups: [], connections: [], session_only: true };
    else if (method === 3288919527) value = { locked: false, available: false, idle_minutes: 0 };
    else if (method === 1509178199) value = { enabled: false, drafts: [] };
    else if (method === 2326168153 || method === 2007269789) value = {};
    else if (method === 841988121) value = { entries: [], active: '' };
    else if (method === 1630420637) value = { sessions: {}, job: '' };
    else if (method === 2404688278)
      value = { path: args[1] || '/local', parent: '/', entries: [], truncated: false };
    else if (method === 706236747) value = 0;
    else if (method === 57220462)
      value = [
        {
          id: 'active-transfer',
          workspace: 'background',
          name: 'archive.zip',
          direction: 'upload',
          state: 'running',
          total: 100,
          completed: 50,
          sequence: 1,
          target: 'test@example.invalid:22',
          source_path: '/local/archive.zip',
          destination_path: '/remote/archive.zip',
          resumable: false,
          cleanup_required: false,
          resume_persisted: false,
          temporary_path: '',
          error: '',
          retryable: false,
          batch_id: 'background',
          phase: '',
          speed: 10,
          remaining_seconds: 5,
          directory: false,
        },
      ];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(value),
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Workbench tools' }).click();
  await page.getByRole('menuitem', { name: 'File transfers', exact: true }).click();
  await expect(
    page.getByRole('tab', { name: 'File transfers', exact: true, selected: true }),
  ).toBeVisible();
  const original = await page.locator('.file-transfer-workspace').elementHandle();
  await expect(page.getByRole('heading', { name: 'Transfers', exact: true })).toHaveCount(0);
  await page.locator('.file-tool-tasks-toggle').click();
  await expect(page.locator('.file-tool-workspace .transfer-panel')).toBeVisible();
  const route = page.locator('[data-transfer-id="active-transfer"] .transfer-route');
  await expect(route).toContainText('/local/archive.zip');
  await expect(route).toContainText('/remote/archive.zip');
  await expect(page.locator('.transfer-panel')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Connection center', exact: true }).click();
  await page.getByRole('button', { name: /Task center/ }).click();
  const center = page.getByRole('dialog', { name: 'Task center' });
  await expect(center.getByRole('button', { name: /Automatic backup/ })).toBeVisible();
  await center.getByRole('button', { name: /Transfers/ }).click();
  await expect(center).toHaveCount(0);
  await expect(page.locator('.transfer-panel')).toBeVisible();
  await page.getByRole('tab', { name: 'File transfers', exact: true }).click();
  await expect(page.locator('.file-tool-workspace .transfer-panel')).toBeVisible();
  await expect(page.locator('.transfer-panel')).toHaveCount(1);
  expect(
    await original!.evaluate(
      (element) => element === document.querySelector('.file-transfer-workspace'),
    ),
  ).toBe(true);
  await page.locator('[data-workspace-id="file-transfers"] .tab-close').click();
  await expect(page.getByRole('tab', { name: 'File transfers', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Transfers', exact: true })).toHaveCount(0);
  await page
    .locator('.workbench-status')
    .getByRole('button', { name: /transfer/i })
    .click();
  await expect(page.getByRole('heading', { name: 'Transfers', exact: true })).toBeVisible();
  await expect(page.locator('[data-transfer-id="active-transfer"]')).toContainText('archive.zip');
  expect(calls).not.toContain(3293823215);
});

test('the editor saves normally without commands and explicitly saves and validates from its toolbar', async ({
  page,
}) => {
  const actions: unknown[][] = [];
  await page.route('**/wails/runtime*', async (route) => {
    const body = route.request().postDataJSON();
    let value: unknown = null;
    if (body?.args?.methodID === 1754201140)
      value = {
        enabled: true,
        validate: 'check-config',
        reload: 'reload-service',
        health_check: '',
        versions: [],
      };
    if (body?.args?.methodID === 2078851123) {
      actions.push(body.args.args);
      value = {
        stdout: 'validation output',
        duration_ms: 20,
        stderr: '',
        exit_code: 0,
        truncated: false,
        error: '',
      };
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(value),
    });
  });
  await page.goto('/e2e/workflow.html');
  await page.getByRole('button', { name: 'Configuration editor', exact: true }).click();
  await page.locator('.cm-content').fill('first edit');
  await page.locator('.editor-save').click();
  expect(actions).toHaveLength(0);
  await page.locator('.cm-content').fill('second edit');
  await page.getByRole('button', { name: 'Save and validate', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('validation output');
  expect(actions).toEqual([['owner-1', '/tmp/config', 'validate', 'check-config']]);
  await expect(page.getByRole('button', { name: 'Confirm reload' })).toBeEnabled();
});
