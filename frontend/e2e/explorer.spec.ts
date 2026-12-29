import { expect, test, type Page } from '@playwright/test';
import { mockSSH } from './ssh-workflow';
import { demoSamples } from './demo/data';

test('only the active SSH instance contributes readings and file progress', async ({ page }) => {
  await openWorkbench(page);
  const status = page.locator('.status-metrics');
  await page.evaluate((sample) => {
    const runtime = Reflect.get(window, '_wails');
    for (const id of ['host-a', 'host-b']) {
      runtime.dispatchWailsEvent({
        name: 'monitor:sample',
        data: {
          id,
          sample: { ...sample, time: new Date().toISOString(), cpu: id === 'host-a' ? 31 : 92 },
          error: '',
        },
      });
      runtime.dispatchWailsEvent({
        name: 'transfer:changed',
        data: {
          id,
          workspace: id,
          sequence: 1,
          state: 'running',
          name: id + '.log',
          completed: 128,
          total: 512,
        },
      });
    }
  }, demoSamples[0]);
  await expect(status).toContainText('31.0%');
  await expect(status.locator('.status-cpu-history rect')).toHaveCount(1);
  await expect(status).not.toContainText('92.0%');
  const progress = page.locator('.file-transfer-summary');
  await expect(progress).toContainText('host-a.log');
  await expect(progress.locator('progress')).toHaveAttribute('value', '128');
  await status.getByRole('button', { name: /^CPU/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Processes, services and ports' });
  await expect(dialog).toContainText('Sort by CPU');
  await page.keyboard.press('Escape');
  await page.locator('[data-workspace-tool="monitor"]').click();
  await status.locator('.status-network').click();
  await expect(page.locator('.monitor-dock-expanded')).toBeVisible();
  await expect(status).toBeEmpty();
});

async function openWorkbench(page: Page) {
  const ssh = await mockSSH(page, false, []);
  await page.route('**/wails/runtime*', async (route) => {
    const request = route.request().postDataJSON()?.args;
    const method = request?.methodID;
    const responses: Record<number, unknown> = {
      1062881001: { os: 'linux', shell: 'bash', distribution: 'ubuntu' },
      2883598345: { items: [], time: new Date().toISOString(), truncated: false, warning: '' },
      3198086081: {
        groups: [],
        session_only: true,
        connections: [
          {
            id: 'server',
            name: 'Production',
            group_id: '',
            protocol: 'ssh',
            host: 'app.example.invalid',
            port: 22,
            username: 'deploy',
            credential_id: '',
          },
          {
            id: 'second',
            name: 'Staging',
            group_id: '',
            protocol: 'ssh',
            host: 'other.example.invalid',
            port: 22,
            username: 'deploy',
            credential_id: '',
          },
        ],
      },
      3288919527: { locked: false, available: false, idle_minutes: 0 },
      1509178199: { enabled: false, drafts: [] },
      2326168153: {},
      2007269789: {},
      841988121: { entries: [], active: '' },
      1630420637: { sessions: {}, job: '' },
      1921920895: {
        id: request?.args?.[0] === 'second' ? 'host-b' : 'host-a',
        steps: [],
      },
      545072008: [{ id: 'test', name: 'Print directory', body: 'pwd', group: 'Basics' }],
      4146110861: [{ id: '$1', name: 'build-work', attached: false }],
      1076501247: { ...request?.args?.[1], revision: 'v2' },
      2823202634: ['/config'],
      3633674134: [{ id: 'abc', name: 'sidecar', state: 'running' }],
      674335763: {
        matches: [{ path: '/release.conf', line: 1, text: 'original file' }],
        scanned: 1,
        issues: [],
      },
    };
    if (!(method in responses)) return route.fallback();
    await route.fulfill({ json: responses[method] });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const catalog = page.locator('.catalog-toggle');
  await catalog.click();
  await expect(page.locator('.connection-groups')).toBeHidden();
  await expect(catalog).toHaveAttribute('aria-pressed', 'false');
  await catalog.click();
  await expect(page.locator('.connection-groups')).toBeVisible();
  await page.evaluate(() => {
    Reflect.get(window, '_wails').streamFactory = (name: string) => {
      const socket = new WebSocket(`ws://${location.host}/ssh-fixture/${name}`);
      socket.binaryType = 'arraybuffer';
      return socket;
    };
  });
  await page.getByRole('button', { name: 'Connect to Production', exact: true }).click();
  await ssh.connected();
  await expect(page.locator('.file-panel:visible')).toBeVisible();
  await expect(page.locator('.connection-feedback:visible')).toHaveCount(0);
  return ssh;
}

test('previewing a workbench palette is transient and committing preserves the terminal', async ({
  page,
}) => {
  await openWorkbench(page);
  const term = await page.locator('.xterm:visible').first().elementHandle();
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await settings.click();
  const nord = page.getByRole('button', { name: 'Nord', exact: true });
  const root = page.locator('html');
  await nord.hover();
  await expect(root).toHaveAttribute('data-scheme', 'nord');
  await page.mouse.move(5, 5);
  await expect(root).toHaveAttribute('data-scheme', 'termquay');
  await nord.click();
  await settings.click();
  await expect(root).toHaveAttribute('data-scheme', 'nord');
  expect(
    await page
      .locator('.xterm:visible')
      .first()
      .evaluate((node, before) => node === before, term),
  ).toBe(true);
  await expect(page.locator('.terminal-view:visible').first()).toHaveCSS(
    'background-color',
    'rgb(46, 52, 64)',
  );
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-scheme', 'termquay');
  await settings.click();
  await page.getByRole('button', { name: 'Catppuccin Latte' }).click();
  await expect(root).toHaveAttribute('data-scheme', 'latte');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveAttribute('data-scheme', 'nord');
  await page.getByRole('button', { name: 'Restore defaults', exact: true }).click();
  await expect(root).toHaveAttribute('data-scheme', 'termquay');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-scheme', 'termquay');
});

test('previous save restores an undoable draft without a second remote write', async ({ page }) => {
  await openWorkbench(page);
  let writes = 0;
  page.on('request', (request) => {
    if (
      request.url().includes('/wails/runtime') &&
      request.postDataJSON()?.args?.methodID === 1076501247
    )
      writes++;
  });
  await page.locator('[data-tree-path="/release.conf"] .file-name').dblclick();
  const editor = page.locator('.editor-tab .cm-content').first();
  await editor.click();
  await page.keyboard.type('modified');
  await page
    .locator('.editor-toolbar')
    .getByRole('button', { name: /^Save / })
    .click();
  await page.getByRole('button', { name: 'Compare with previous save' }).click();
  await expect(page.locator('.conflict-editors')).toContainText('original file');
  await page.getByRole('button', { name: 'Replace draft with previous version' }).click();
  await expect(editor).not.toContainText('modified');
  await page.locator('.editor-toolbar').getByRole('button', { name: /^Undo/ }).click();
  await expect(editor).toContainText('modified');
  expect(writes).toBe(1);
});

test('workspace navigation and SSH tools preserve live panes and unsaved files', async ({
  page,
}) => {
  await openWorkbench(page);
  const rail = page.getByRole('navigation', { name: 'Activity bar' });
  const terminal = page.locator('.terminal-tab .xterm');
  const instance = await terminal.elementHandle();
  await expect(page.locator('.explorer-list [role=tab]')).toContainText('Production');
  await page.locator('.command-center__input').click();
  await page.getByRole('combobox').fill('release.conf');
  await page.getByRole('option', { name: /release.conf/ }).click();
  const editor = page.locator('.cm-content');
  await expect(editor).toContainText('original file');
  await expect(page.locator('.command-center__input')).toContainText('release.conf');
  await page.getByRole('button', { name: 'Go back', exact: true }).click();
  await expect(terminal).toBeVisible();
  await page.getByRole('button', { name: 'Go forward', exact: true }).click();
  await expect(editor).toBeVisible();
  await editor.click();
  await page.keyboard.type('draft');
  await page.getByRole('button', { name: 'Show terminal and file side by side' }).click();
  await expect(terminal).toBeVisible();
  expect((await editor.boundingBox())!.x).toBeLessThan((await terminal.boundingBox())!.x);
  await page.screenshot({ path: test.info().outputPath('workbench.png') });
  await page.getByRole('button', { name: 'Toggle terminal below the editor' }).click();
  await expect(terminal).toBeVisible();
  expect((await terminal.boundingBox())!.y).toBeGreaterThan((await editor.boundingBox())!.y);
  await rail.locator('[data-workspace-tool="search"]').click();
  const query = page.getByRole('textbox', { name: 'Search text' });
  await expect(query).toBeFocused();
  await query.fill('original');
  await query.press('Enter');
  await expect(page.locator('.file-search-results')).toContainText('/release.conf:1');
  await rail.locator('[data-workspace-tool="logs"]').click();
  await expect(page.locator('.ssh-left-tools')).toContainText('deploy@app.example.invalid');
  await rail.locator('[data-workspace-tool="search"]').click();
  await expect(query).toHaveValue('original');
  await page.locator('.file-search-results button').click();
  await expect(editor).toContainText('draft');
  await rail.locator('[data-workspace-tool="files"]').click();
  await rail.locator('[data-workspace-tool="files"]').click();
  await expect(page.locator('.workspace-switcher [role=tab]')).toContainText('Production');
  await page.locator('.catalog-toggle').click();
  await page
    .locator('.connection-sidebar')
    .getByRole('button', { name: 'Connection center' })
    .click();
  await expect(page.locator('.connection-catalog')).toBeVisible();
  await page.getByRole('button', { name: 'Go back', exact: true }).click();
  await expect(editor).toContainText('draft');
  expect(await terminal.evaluate((node, original) => node === original, instance)).toBe(true);
});

test('every left activity toggles the same dock, with one selected button and no modal', async ({
  page,
}) => {
  await openWorkbench(page);
  const rail = page.locator('.activity-bar');
  const buttons = rail.getByRole('button');
  const shown = page.locator('.file-dock:visible');
  const selected = rail.locator('[aria-pressed=true]');
  const tools = ['connections', 'files', 'search', 'terminal', 'logs', 'snippets'];
  await expect(buttons).toHaveCount(tools.length);
  await buttons.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(buttons.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(buttons.last()).toBeFocused();
  for (const width of [1440, 760]) {
    await page.setViewportSize({ width, height: 720 });
    let bounds;
    for (const [index, tool] of tools.entries()) {
      const button = buttons.nth(index);
      await button.click();
      await expect(selected).toHaveCount(1);
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(shown).toHaveAttribute('data-active-tool', tool);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const rect = await shown.boundingBox();
      bounds ??= rect;
      expect(rect).toEqual(bounds);
    }
    await buttons.last().click();
    for (const button of await buttons.all()) {
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await button.click();
      await expect(selected).toHaveCount(0);
      await expect(shown).toHaveCount(0);
      await expect(
        page.getByRole('textbox', { name: 'Terminal input', exact: true }),
      ).toBeFocused();
    }
  }
});

test('right tools, Docker and transfers toggle independently of the selected activity', async ({
  page,
}) => {
  await openWorkbench(page);
  const control = (id: string) => page.locator(`[data-workspace-tool="${id}"]:visible`);
  const monitor = control('monitor');
  const ai = control('ai');
  await monitor.click();
  await expect(monitor).toHaveAttribute('aria-pressed', 'true');
  await ai.click();
  await expect(monitor).toHaveAttribute('aria-pressed', 'false');
  await expect(ai).toHaveAttribute('aria-pressed', 'true');
  await ai.click();
  await expect(page.locator('.monitor-dock:visible,.ai-dock:visible')).toHaveCount(0);
  await expect(control('files')).toHaveAttribute('aria-pressed', 'true');
  for (const [id, selector] of [
    ['transfers', '.transfer-panel'],
    ['docker', '.docker-workspace'],
  ] as const) {
    const button = control(id);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(selector)).toBeVisible();
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator(selector)).toBeHidden();
    await expect(control('files')).toHaveAttribute('aria-pressed', 'true');
  }
});

test('terminal list creates and selects live sessions and snippets require review', async ({
  page,
}) => {
  const ssh = await openWorkbench(page);
  const rail = page.locator('.activity-bar');
  const list = page.locator('.ssh-left-tools');
  await rail.locator('[data-workspace-tool="terminal"]').click();
  for (const [label, entry] of [
    ['tmux sessions', 'build-work'],
    ['Docker containers', 'sidecar'],
    ['Directory bookmarks', '/config'],
  ]) {
    const group = list.getByRole('button', { name: label, exact: true });
    await group.click();
    await expect(list.locator('.sidebar-entry').filter({ hasText: entry })).toBeVisible();
  }
  await list.getByRole('button', { name: 'New terminal' }).click();
  await expect(list.locator('[aria-current]')).toHaveText('Terminal 2');
  await list.getByRole('button', { name: 'Terminal 1' }).click();
  await expect(page.locator('[data-tab-id="host-a"] .xterm-helper-textarea')).toBeFocused();
  await rail.locator('[data-workspace-tool="snippets"]').click();
  await list.getByRole('button', { name: /Print directory/ }).click();
  await expect(page.getByRole('dialog')).toContainText('pwd');
  expect(ssh.inputs).toEqual([]);
  await page.keyboard.press('Escape');
  await rail.locator('[data-workspace-tool="logs"]').click();
  await list.getByRole('textbox').fill('/srv/app.log');
  await rail.locator('.catalog-toggle').click();
  await page.locator('.connection-sidebar__target').filter({ hasText: 'Staging' }).click();
  await expect(page.locator('.command-center__input')).toContainText('Staging');
  await expect(page.locator('.file-panel:visible')).toBeVisible();
  await page.locator('.explorer-list:visible').getByRole('tab', { name: 'Production' }).click();
  await expect(rail.locator('.catalog-toggle')).toHaveAttribute('aria-pressed', 'true');
  await rail.locator('[data-workspace-tool="logs"]').click();
  await expect(page.locator('.ssh-left-tools:visible input:visible')).toHaveValue('/srv/app.log');
});
