import { expect, test } from '@playwright/test';
import { sshWorkflow } from './ssh-workflow';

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
