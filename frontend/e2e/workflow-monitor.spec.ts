import { expect, test } from '@playwright/test';
import { demoSamples } from './demo/data';
import { sshWorkflow } from './ssh-workflow';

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
  const full = panel.getByRole('button', { name: 'Full monitoring view' });
  await full.click();
  await expect(panel.locator('..')).toHaveAttribute('data-full', 'true');
  await full.page().keyboard.press('Escape');
  await expect(full).toHaveAttribute('aria-pressed', 'false');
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
  await expect(canvas).toHaveCount(0);
  const hiddenTime = Date.now() - started + 1;
  await emit(29, hiddenTime);
  await emit(64, hiddenTime + 1000);
  await page.getByRole('button', { name: 'Monitoring', exact: true }).click();
  await expect(cpu).toContainText('64.0%');
  await live.press('ArrowLeft');
  await expect(cpu).toContainText('29.0%');
  const switchPage = page.getByRole('button', { name: 'Configuration editor' });
  await switchPage.click();
  await expect(page.locator('.monitor-canvas canvas')).toHaveCount(0);
  await emit(42, hiddenTime + 2000);
  await switchPage.click();
  await expect(cpu).toContainText('42.0%');
  await live.press('ArrowLeft');
  await expect(cpu).toContainText('64.0%');
  expect(subscriptions).toEqual([510329004]);
});

test('SSH monitoring starts collapsed and follows the connection across disconnect and reconnect', async ({
  page,
}) => {
  const ssh = await sshWorkflow(page);
  const subscriptions = () =>
    ssh.calls.filter((call) => call.method === 510329004 || call.method === 86316371);
  const first = { method: 510329004, args: ['host-a'] };
  const stop = { method: 86316371, args: ['host-a'] };
  const next = { method: 510329004, args: ['host-a-next'] };
  await expect(page.locator('.monitor-dock')).toBeHidden();
  await expect.poll(subscriptions).toEqual([first]);
  await page.getByRole('button', { name: 'Disconnect SSH' }).click();
  await expect.poll(subscriptions).toEqual([first, stop]);
  await page.getByRole('button', { name: 'Reconnect SSH' }).click();
  await expect.poll(subscriptions).toEqual([first, stop, next]);
  await page.getByRole('button', { name: 'Monitoring', exact: true }).click();
  await expect(page.locator('.monitor-dock')).toBeVisible();
  expect(subscriptions()).toEqual([first, stop, next]);
});
