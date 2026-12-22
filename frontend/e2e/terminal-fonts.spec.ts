import { expect, test } from '@playwright/test';
import { expectBundledFontGrid } from './open-terminal';

for (const renderer of ['dom', 'webgl'] as const) {
  test(`a delayed bundled font updates the live terminal cell grid (${renderer})`, async ({
    page,
  }) => {
    const sizes: { cols: number; rows: number }[] = [];
    let streams = 0;
    let releaseFont!: () => void;
    const waitForRelease = new Promise<void>((resolve) => {
      releaseFont = resolve;
    });
    await page.route(/geist-mono-latin-wght-normal\.woff2/, async (route) => {
      await waitForRelease;
      await route.continue();
    });
    await page.route('**/wails/runtime*', (route) => {
      const request = route.request().postDataJSON()?.args;
      if (request?.methodID === 2615775029) {
        const [, cols, rows] = request.args;
        sizes.push({ cols, rows });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    });
    await page.routeWebSocket('**/terminal-fixture', (socket) => {
      streams++;
      socket.send(Buffer.from('Status 状态\r\n'));
    });
    await page.goto('/e2e/terminal.html?renderer=' + renderer, { waitUntil: 'domcontentloaded' });
    const screen = page.locator('.xterm-screen');
    try {
      await expect(screen).toBeVisible();
      await expect.poll(() => sizes.length).toBeGreaterThan(0);
      if (renderer === 'webgl') await expect(screen.locator('canvas').first()).toBeVisible();
      else await expect(screen).toContainText('Status 状态');
      expect(
        await page.evaluate(() => document.fonts.check('14px "Geist Mono Variable"', 'W')),
      ).toBe(false);
    } finally {
      releaseFont();
    }
    await expectBundledFontGrid(page, renderer, sizes);
    expect(streams).toBe(1);
    if (renderer === 'dom') await expect(screen).toContainText('Status 状态');
  });
}
