import { expect, test } from '@playwright/test';

for (const renderer of ['dom', 'webgl']) {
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
    const expected = await page.evaluate(async (mode) => {
      await document.fonts.load('14px "Geist Mono Variable"', 'W');
      const context = new OffscreenCanvas(80, 80).getContext('2d')!;
      context.font = '14px "Geist Mono Variable"';
      const metrics = context.measureText('W');
      const height = Math.ceil(
        (metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent) * devicePixelRatio,
      );
      return {
        width:
          mode === 'webgl'
            ? Math.floor(metrics.width * devicePixelRatio) / devicePixelRatio
            : metrics.width,
        height: Math.floor(height * 1.3) / devicePixelRatio,
      };
    }, renderer);
    await expect
      .poll(async () => {
        const box = (await screen.boundingBox())!;
        const { cols, rows } = sizes[sizes.length - 1];
        return Math.max(
          Math.abs(box.width - expected.width * cols),
          Math.abs(box.height - expected.height * rows),
        );
      })
      .toBeLessThanOrEqual(1);
    expect(streams).toBe(1);
    if (renderer === 'dom') await expect(screen).toContainText('Status 状态');
  });
}
