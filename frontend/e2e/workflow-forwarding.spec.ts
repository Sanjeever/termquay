import { expect, test } from '@playwright/test';
import { sshWorkflow } from './ssh-workflow';

for (const language of ['en', 'zh-CN']) {
  test(`forwarding opens in a dialog and retains its draft and automatic tunnel (${language})`, async ({
    page,
  }) => {
    const { calls } = await sshWorkflow(page, language, true);
    const button = page.locator('.ssh-toolbar').getByRole('button', {
      name: language === 'en' ? 'Port forwarding' : '端口转发',
      exact: true,
    });
    const dock = page.getByRole('dialog');
    await expect.poll(() => calls.filter((call) => call.method === 4013407056).length).toBe(1);
    await expect(dock).toBeHidden();
    await expect(button.locator('.workspace-tool-count')).toHaveText('1');
    const terminal = await page.locator('.terminal-view').first().elementHandle();
    const terminalInput = page.getByRole('textbox', {
      name: language === 'en' ? 'Terminal input' : '终端输入',
      exact: true,
    });
    await terminalInput.focus();
    const before = await page.locator('.ssh-panels').boundingBox();
    await button.click();
    await expect(dock).toBeVisible();
    await expect(dock.locator('form')).toBeHidden();
    await expect(dock.locator('.tunnel-row')).toContainText('127.0.0.1:13306');
    expect((await page.locator('.ssh-panels').boundingBox())!.height).toBe(before!.height);
    await dock
      .getByRole('button', { name: language === 'en' ? 'New' : '新建', exact: true })
      .click();
    const input = dock.getByRole('textbox', {
      name: language === 'en' ? 'Listen IP' : '监听 IP',
      exact: true,
    });
    await input.fill('127.0.0.2');
    await page.screenshot({ path: test.info().outputPath(`forwarding-wide-${language}.png`) });
    await input.press('Escape');
    await expect(button).toBeFocused();
    await page
      .locator('.ssh-toolbar')
      .getByRole('button', {
        name: language === 'en' ? 'Monitoring' : '监控',
        exact: true,
      })
      .click();
    await expect(dock).toBeHidden();
    await expect(page.locator('.monitor-dock')).toBeVisible();
    await button.click();
    await expect(input).toHaveValue('127.0.0.2');
    await page.setViewportSize({ width: 620, height: 650 });
    await expect(dock).toBeVisible();
    await expect(input).toHaveValue('127.0.0.2');
    expect(await dock.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: test.info().outputPath(`forwarding-narrow-${language}.png`) });
    await input.press('Escape');
    await expect(dock).toBeHidden();
    await expect(button).toBeFocused();
    await button.click();
    await expect(input).toHaveValue('127.0.0.2');
    expect(await terminal!.evaluate((element) => element.isConnected)).toBe(true);
    expect(calls.filter((call) => call.method === 4013407056)).toHaveLength(1);
    expect(calls.filter((call) => call.method === 3780901500)).toHaveLength(0);
  });
}

test('forwarding route follows local, remote and dynamic form values without starting a tunnel', async ({
  page,
}) => {
  await page.route('**/wails/runtime*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.goto('/e2e/workflow.html');
  await page.getByRole('button', { name: 'Port forwarding', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.locator('.tunnel-route-details summary').click();
  const route = page.getByRole('list', { name: 'Forwarding route' });
  await expect(route).toContainText('This computer');
  await page.getByRole('spinbutton', { name: 'Listen port', exact: true }).fill('13306');
  await page
    .getByRole('spinbutton', { name: 'Forward destination port', exact: true })
    .fill('3306');
  await expect(route).toContainText('127.0.0.1:13306');
  await expect(route).toContainText('127.0.0.1:3306');
  await expect(route).toContainText('Destination reached by SSH host');
  await page.getByText('Remote', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Remote', exact: true })).toBeChecked();
  await expect(route.locator('li').first()).toContainText('SSH host');
  await expect(route).toContainText('Destination reached by this computer');
  await page.getByRole('radio', { name: 'Remote', exact: true }).press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Dynamic SOCKS5' })).toBeChecked();
  await expect(route).toContainText('Requested by SOCKS5 client');
  await expect(page.getByRole('spinbutton', { name: 'Forward destination port' })).toHaveCount(0);
  await page.setViewportSize({ width: 620, height: 650 });
  await page.getByRole('button', { name: 'Chinese', exact: true }).click();
  await expect(page.getByRole('list', { name: '转发路径' })).toContainText('由 SOCKS5 客户端指定');
  expect(
    await page
      .locator('.tunnel-panel')
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
});
