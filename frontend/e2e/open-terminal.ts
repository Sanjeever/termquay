import { expect, type Page } from '@playwright/test';

export async function openTerminal(page: Page, output = 'ready\r\n') {
  const inputs: string[] = [];
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.routeWebSocket('**/terminal-fixture', (socket) => {
    socket.onMessage((data) => {
      const frame = Buffer.isBuffer(data) ? data : Buffer.from(data);
      if (frame[0] === 0) inputs.push(frame.subarray(1).toString('utf8'));
    });
    socket.send(Buffer.from(output));
  });
  await page.goto('/e2e/terminal.html');
  await page.getByRole('textbox', { name: 'Terminal input' }).focus();
  return inputs;
}

export async function expectBundledFontGrid(
  page: Page,
  renderer: 'dom' | 'webgl',
  sizes: readonly { cols: number; rows: number }[],
) {
  const screen = page.locator('.xterm-screen');
  await expect.poll(() => sizes.length).toBeGreaterThan(0);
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
}
