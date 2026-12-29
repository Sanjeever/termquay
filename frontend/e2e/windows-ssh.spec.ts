import { expect, test } from '@playwright/test';
import { mockSSH } from './ssh-workflow';

test('Windows SSH offers the detected interpreters and keeps separate live terminals', async ({
  page,
}) => {
  const ssh = await mockSSH(page);
  const opened: unknown[][] = [];
  await page.route('**/wails/runtime*', async (route) => {
    const body = route.request().postDataJSON();
    const method = body?.args?.methodID;
    if (method === 1062881001) {
      await route.fulfill({
        json: {
          os: 'windows',
          default_shell: 'cmd',
          shell: 'powershell',
          cmd: true,
          pwsh: false,
          services: true,
        },
      });
    } else if (method === 605566340) {
      opened.push(body.args.args);
      await route.fulfill({ json: { id: 'powershell-terminal' } });
    } else await route.fallback();
  });
  await page.goto('/e2e/workflow.html?scene=ssh&language=en');
  await ssh.connected();
  const original = page.locator('[data-tab-id="host-a"] .xterm');
  await expect(original).toBeVisible();
  const instance = await original.elementHandle();
  await page.getByRole('button', { name: 'Remote terminal', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'cmd.exe' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'PowerShell 7' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Windows PowerShell' }).click();
  await expect(page.locator('[data-tab-id="powershell-terminal"] .xterm')).toBeVisible();
  expect(opened).toEqual([['host-a', 'powershell']]);
  await page.getByRole('tab', { name: /cmd 1/ }).click();
  await expect(original).toBeVisible();
  expect(await original.evaluate((node, previous) => node === previous, instance)).toBe(true);
  expect(ssh.inputs).toEqual([]);
});
