import { expect, test } from '@playwright/test';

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
  const combined = (await row.locator('.connection-host').textContent())!;
  expect(combined).toContain('@');
  const address = combined.slice(combined.lastIndexOf('@') + 1);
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
    const first = page.locator('.connection-name').first();
    const title = await first.locator('strong').boundingBox();
    const address = await first.locator('.connection-address-text').boundingBox();
    expect(address!.y).toBeGreaterThanOrEqual(title!.y + title!.height - 1);
    expect(address!.x).toBe(title!.x);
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
    const rail = page.locator('.activity-bar');
    const files = rail.locator('[data-workspace-tool="files"]');
    const monitor = toolbar.locator('[data-workspace-tool="monitor"]');
    await files.focus();
    await page.keyboard.press('ArrowRight');
    await expect(rail.locator('.catalog-toggle')).toBeFocused();
    await monitor.focus();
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

test('the connection sidebar keeps filters, selection and the foreground terminal', async ({
  page,
}) => {
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto('/e2e/workflow.html?scene=terminal&language=en');
  const terminal = page.locator('.xterm:visible').first();
  await expect(terminal).toBeVisible();
  const original = await terminal.elementHandle();
  await page.locator('.catalog-toggle').click();
  const panel = page.locator('.connection-sidebar');
  await expect(panel).toBeVisible();
  await expect(page.locator('.file-dock:visible')).toHaveCount(0);
  const filter = panel.getByRole('searchbox');
  await expect(filter).toBeFocused();
  const name = await panel.locator('.connection-sidebar__target[aria-current] strong').innerText();
  await panel.getByRole('button', { name: 'Compact connections' }).click();
  const current = panel.locator('.connection-sidebar__target[aria-current]');
  await expect(current.locator('small').first()).toBeHidden();
  await current.hover();
  await expect(page.getByRole('tooltip')).toContainText('SSH');
  await filter.fill(name);
  await expect(panel.locator('.connection-sidebar__row')).toHaveCount(1);
  await page.setViewportSize({ width: 900, height: 600 });
  await expect(panel).toBeInViewport();
  await filter.press('ArrowDown');
  await expect(panel.locator('.connection-sidebar__target')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  expect(await terminal.evaluate((node, old) => node === old, original)).toBe(true);
  await page.locator('.catalog-toggle').click();
  await panel.getByRole('button', { name: 'Connection center' }).click();
  await expect(page.locator('.connection-catalog input').first()).toHaveValue(name);
});
