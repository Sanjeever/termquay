import { expect, test } from '@playwright/test';
import { mockSSH } from './ssh-workflow';

test('workspace navigation and SSH tools preserve live panes and unsaved files', async ({
  page,
}) => {
  const ssh = await mockSSH(page);
  await page.route('**/wails/runtime*', async (route) => {
    const method = route.request().postDataJSON()?.args?.methodID;
    const responses: Record<number, unknown> = {
      3198086081: {
        groups: [],
        session_only: true,
        connections: [
          {
            id: 'server',
            name: 'Production',
            group_id: '',
            protocol: 'ssh',
            host: 'app.example.invalid',
            port: 22,
            username: 'deploy',
            credential_id: '',
          },
        ],
      },
      3288919527: { locked: false, available: false, idle_minutes: 0 },
      1509178199: { enabled: false, drafts: [] },
      2326168153: {},
      2007269789: {},
      841988121: { entries: [], active: '' },
      1630420637: { sessions: {}, job: '' },
      1921920895: { id: 'host-a', steps: [] },
    };
    if (!(method in responses)) return route.fallback();
    await route.fulfill({ json: responses[method] });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.evaluate(() => {
    Reflect.get(window, '_wails').streamFactory = (name: string) => {
      const socket = new WebSocket(`ws://${location.host}/ssh-fixture/${name}`);
      socket.binaryType = 'arraybuffer';
      return socket;
    };
  });
  await page.getByRole('button', { name: 'Connect to Production', exact: true }).click();
  await ssh.connected();
  const rail = page.getByRole('navigation', { name: 'Activity bar' });
  const terminal = page.locator('.terminal-tab .xterm');
  const instance = await terminal.elementHandle();
  await expect(page.locator('.explorer-list [role=tab]')).toContainText('Production');
  await page.locator('.command-center__input').click();
  await page.getByRole('combobox').fill('release.conf');
  await page.getByRole('option', { name: /release.conf/ }).click();
  const editor = page.locator('.cm-content');
  await expect(editor).toContainText('original file');
  await expect(page.locator('.command-center__input')).toContainText('release.conf');
  await page.getByRole('button', { name: 'Go back', exact: true }).click();
  await expect(terminal).toBeVisible();
  await page.getByRole('button', { name: 'Go forward', exact: true }).click();
  await expect(editor).toBeVisible();
  await editor.click();
  await page.keyboard.type('draft');
  await page.getByRole('button', { name: 'Show terminal and file side by side' }).click();
  await expect(terminal).toBeVisible();
  expect((await editor.boundingBox())!.x).toBeLessThan((await terminal.boundingBox())!.x);
  await page.screenshot({ path: test.info().outputPath('workbench.png') });
  await page.getByRole('button', { name: 'Toggle terminal below the editor' }).click();
  await expect(terminal).toBeVisible();
  expect((await terminal.boundingBox())!.y).toBeGreaterThan((await editor.boundingBox())!.y);
  await rail.locator('[data-workspace-tool="search"]').click();
  await expect(page.getByRole('dialog')).toContainText('Search remote files');
  await page.keyboard.press('Escape');
  await rail.locator('[data-workspace-tool="logs"]').click();
  await expect(page.getByRole('dialog')).toContainText('deploy@app.example.invalid');
  await page.keyboard.press('Escape');
  await rail.locator('[data-workspace-tool="files"]').click();
  await expect(page.locator('.workspace-switcher [role=tab]')).toContainText('Production');
  await page.locator('.catalog-toggle').click();
  await page
    .locator('.connection-sidebar')
    .getByRole('button', { name: 'Connection center' })
    .click();
  await expect(page.locator('.connection-catalog')).toBeVisible();
  await page.getByRole('button', { name: 'Go back', exact: true }).click();
  await expect(editor).toContainText('draft');
  expect(await terminal.evaluate((node, original) => node === original, instance)).toBe(true);
});
