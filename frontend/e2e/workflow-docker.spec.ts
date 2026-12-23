import { expect, test } from '@playwright/test';

test('Docker fills the workspace and keeps long logs inside the log pane', async ({ page }) => {
  const values = new Map<number, unknown>([
    [
      3633674134,
      [
        {
          id: 'a'.repeat(64),
          name: 'web',
          image: 'app:latest',
          state: 'running',
          status: 'Up',
          ports: [],
        },
      ],
    ],
    [1928224569, { mounts: [], health: 'healthy', restart_count: 0, exit_code: 0 }],
    [3965958036, { cpu: 1, time: new Date().toISOString() }],
    [541234366, { text: ('service log ' + 'event '.repeat(50) + '\n').repeat(200) }],
  ]);
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ json: values.get(route.request().postDataJSON()?.args?.methodID) ?? null }),
  );
  await page.goto('/e2e/workflow.html?scene=docker&language=zh-CN');
  const status = page.locator('.workbench-status');
  const sidebar = page.locator('.docker-sidebar');
  await expect(page.locator('.docker-page')).toContainText('healthy');
  await expect(sidebar).toBeVisible();
  const gap = async () => {
    const box = (await sidebar.boundingBox())!;
    return Math.abs((await status.boundingBox())!.y - box.y - box.height);
  };
  expect(await gap()).toBeLessThan(1);
  expect(await status.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
  await page.getByRole('button', { name: '操作', exact: true }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '日志', exact: true }).click();
  const logs = page.locator('.log-source-content');
  await expect(logs).toContainText('service log');
  for (const width of [1280, 750]) {
    await page.setViewportSize({ width, height: 620 });
    expect(await gap()).toBeLessThan(1);
    expect(
      await logs.evaluate(
        (el) => el.scrollHeight > el.clientHeight && el.scrollWidth > el.clientWidth,
      ),
    ).toBe(true);
    await expect(page.locator('.log-source-pane footer')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath(`docker-${width}.png`) });
  }
});
