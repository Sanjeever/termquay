import { expect, test } from '@playwright/test';
import { sshWorkflow } from './ssh-workflow';

test('Markdown opens beside its source and keeps edits through resizing and preview changes', async ({
  page,
}) => {
  await sshWorkflow(page);
  await page.route('**/wails/runtime*', async (route) => {
    const request = route.request().postDataJSON()?.args;
    if (request?.methodID === 504709045 && request.args[1] === '/config') {
      await route.fulfill({
        json: {
          path: '/config',
          parent: '/',
          entries: [
            {
              name: 'README.md',
              path: '/config/README.md',
              mode: '-rw-r--r--',
              size: 32,
              modified: 1700000000000,
              directory: false,
              symlink: false,
            },
          ],
        },
      });
    } else await route.fallback();
  });
  await page.locator('[data-tree-path="/config"] .file-name').click();
  await page.locator('[data-tree-path="/config/README.md"] .file-name').dblclick();
  const editor = page.locator('.cm-content:visible');
  const preview = page.locator('.markdown-preview:visible');
  await expect(preview).toContainText('original file');
  await editor.click();
  await page.keyboard.type('draft');
  await expect(preview).toContainText('draft');
  const divider = page.locator('.markdown-panes [role=separator]');
  await expect(divider).toHaveAttribute('aria-orientation', 'vertical');
  await divider.press('ArrowRight');
  await expect(divider).toHaveAttribute('aria-valuenow', '60');
  await page.setViewportSize({ width: 560, height: 720 });
  await expect(divider).toHaveAttribute('aria-orientation', 'horizontal');
  await page.locator('.markdown-toolbar button').nth(1).click();
  await expect(editor).toHaveCount(0);
  await page.locator('.markdown-toolbar button').nth(2).click();
  await expect(editor).toContainText('draft');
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
  expect((await editor.boundingBox())!.x).toBeLessThan((await terminal.boundingBox())!.x);
  expect(ssh.calls.filter((call) => call.method === 272076810)).toHaveLength(calls);
});

test('dragging an SSH tab splits and merges live panes', async ({ page }) => {
  const ssh = await sshWorkflow(page);
  const term = await page.locator('.xterm:visible').first().elementHandle();
  await page.locator('[data-tree-path="/release.conf"] .file-name').dblclick();
  const editor = page.locator('.cm-editor:visible');
  await editor.locator('.cm-content').click();
  await page.keyboard.type('keep');
  const tab = page.locator('.pane-tabs').getByRole('tab', { name: 'release.conf' });
  const area = page.locator('.workspace-panes');
  const rect = await area.boundingBox();
  await tab.dragTo(area, { targetPosition: { x: 12, y: rect!.height / 2 } });
  await expect(page.locator('.pane-tabs:visible')).toHaveCount(2);
  await expect(page.locator('.xterm:visible')).toBeVisible();
  expect((await editor.boundingBox())!.x).toBeLessThan(
    (await page.locator('.xterm:visible').boundingBox())!.x,
  );
  await tab.dragTo(area, { targetPosition: { x: rect!.width - 32, y: rect!.height / 2 } });
  await expect(page.locator('.pane-tabs:visible')).toHaveCount(1);
  await expect(editor).toContainText('keep');
  expect(
    await page
      .locator('.xterm')
      .first()
      .evaluate((node, before) => node === before, term),
  ).toBe(true);
  expect(ssh.inputs).toEqual([]);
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

test('independent SSH docks open without replacing the active terminal', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sshWorkflow(page, 'en', false, false, false);
  const terminal = page.locator('.terminal-tab:visible .xterm');
  const original = await terminal.elementHandle();
  await expect(page.locator('.ssh-toolbar [role=tab]')).toHaveCount(0);
  for (const [tool, files, monitoring] of [
    ['files', true, false],
    ['monitor', true, true],
    ['files', false, true],
    ['files', true, true],
  ] as const) {
    await page.locator(`[data-workspace-tool="${tool}"]`).click();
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
  const options = page.getByRole('button', { name: 'Editor view options', exact: true });
  await options.focus();
  await expect(options).toBeFocused();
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
