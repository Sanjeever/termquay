import { expect, test, type Page } from '@playwright/test';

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
