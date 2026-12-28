import { expect, test, type Page } from '@playwright/test';
import { sshWorkflow } from './ssh-workflow';

async function openAssistant(page: Page, language = 'en') {
  const turns: unknown[] = [];
  await sshWorkflow(page, language, false, false, false, turns);
  await page.locator('[data-workspace-tool="ai"]').click();
  await expect(page.locator('.ai-panel')).toBeVisible();
  return turns;
}

test('an assistant starter fills an editable draft without sending a turn', async ({ page }) => {
  const turns: unknown[] = [];
  await sshWorkflow(page, 'en', false, false, false, turns);
  await page.route('**/wails/runtime*', (route) => {
    if (route.request().postDataJSON()?.args?.methodID !== 2699538183) return route.fallback();
    return route.fulfill({
      json: {
        current_target: 'alpha',
        conversation: { id: 'conversation', target: 'alpha' },
        messages: [],
      },
    });
  });
  await page.locator('[data-workspace-tool="ai"]').click();
  const prompt = 'How much disk space is available?';
  await page.getByRole('button', { name: prompt }).click();
  const input = page.locator('.ai-composer textarea');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(prompt);
  await input.fill('Check only the root filesystem');
  await expect(page.getByRole('button', { name: prompt })).toHaveCount(0);
  expect(turns).toEqual([]);
});

test('assistant defaults to Agent and scopes automatic approval to the SSH instance', async ({
  page,
}) => {
  const turns = await openAssistant(page);
  const mode = page.getByRole('button', { name: /Tool permissions/ });
  await expect(mode).toHaveText('Agent');
  await mode.click();
  await page.getByRole('option', { name: 'No approval' }).click();
  await expect(page.getByText(/change this host without asking/)).toBeVisible();
  const input = page.locator('.ai-composer textarea');
  await input.fill('Run the check');
  await input.press('Enter');
  await expect.poll(() => turns.length).toBe(1);
  expect(turns[0]).toMatchObject({ mode: 'auto', workspace: 'host-a' });
  await page.getByRole('button', { name: 'Reconnect SSH' }).click();
  await expect(mode).toHaveText('Agent');
});

test('assistant follows streaming text and viewport changes until the reader scrolls up', async ({
  page,
}) => {
  const { streamReply } = await sshWorkflow(page, 'en', false, false, false, []);
  await page.locator('[data-workspace-tool="ai"]').click();
  const transcript = page.locator('.ai-transcript');
  const distance = () =>
    transcript.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
  await streamReply(1, 'First line\n'.repeat(120));
  await expect(page.locator('.ai-stream-text')).toBeVisible();
  await expect.poll(distance).toBeLessThan(2);
  await page.setViewportSize({ width: 1100, height: 620 });
  await expect.poll(distance).toBeLessThan(2);
  await transcript.evaluate((el) => {
    el.scrollTop = 0;
  });
  const follow = page.getByRole('button', { name: 'Jump to latest and follow replies' });
  await expect(follow).toBeVisible();
  await streamReply(2, 'First line\n'.repeat(160) + 'Second chunk');
  await expect(page.locator('.ai-stream-text')).toContainText('Second chunk');
  expect(await transcript.evaluate((el) => el.scrollTop)).toBe(0);
  await follow.click();
  await expect.poll(distance).toBeLessThan(2);
  await streamReply(3, 'First line\n'.repeat(200) + 'Last chunk');
  await expect(page.locator('.ai-stream-text')).toContainText('Last chunk');
  await expect.poll(distance).toBeLessThan(2);
});

test('assistant restores a pending approval in a narrow panel without executing it', async ({
  page,
}) => {
  const turns: unknown[] = [];
  const { calls } = await sshWorkflow(page, 'en', false, false, false, turns, true);
  await page.setViewportSize({ width: 750, height: 620 });
  const button = page.locator('[data-workspace-tool="ai"]');
  await button.click();
  await expect(page.getByRole('button', { name: 'Approve execution' })).toBeVisible();
  await page.getByRole('button', { name: 'Collapse AI assistant' }).click();
  await button.click();
  await expect(page.locator('.ai-script')).toHaveText('pwd');
  await expect(page.getByRole('button', { name: 'Deny' })).toBeVisible();
  expect(await page.locator('.ai-panel').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  expect(calls.some((call) => call.method === 1643667531)).toBe(false);
  expect(turns).toEqual([]);
});

test('editor selection becomes a reviewable attachment without submitting a prompt', async ({
  page,
}) => {
  const turns: unknown[] = [];
  await sshWorkflow(page, 'en', false, false, true, turns);
  await page.locator('[data-tree-path="/release.conf"] .file-name').dblclick();
  const editor = page.locator('.cm-content:visible');
  await editor.focus();
  await editor.press('Home');
  await editor.press('Shift+End');
  await page
    .locator('.editor-toolbar')
    .getByRole('button', { name: 'Attach to AI conversation' })
    .click();
  const pending = page.locator('.ai-pending-reference');
  await expect(pending).toContainText('/release.conf');
  await expect(pending.locator('pre')).toContainText('original file');
  expect(turns).toEqual([]);
});

test('assistant searches and previews skills and disambiguates template names', async ({
  page,
}) => {
  const turns = await openAssistant(page);
  const input = page.locator('.ai-composer textarea');
  await input.fill('Check the site');
  await page.getByRole('button', { name: 'Browse skills' }).click();
  await expect(page.getByRole('option', { name: /logs/ })).toBeVisible();
  await input.pressSequentially('upstream');
  await page.getByRole('option', { name: /nginx/ }).click();
  await expect(input).toHaveValue('/skill:nginx Check the site');
  await page.locator('.ai-selected-skill summary').click();
  await expect(page.getByText('Review listener settings')).toBeVisible();
  expect(turns).toEqual([]);
  await input.press('Enter');
  await expect.poll(() => turns.length).toBe(1);
  expect(turns[0]).toMatchObject({ text: '/skill:nginx Check the site', mode: 'agent' });
  await input.fill('/prompt:mod');
  await input.press('Tab');
  await expect(input).toHaveValue('/prompt:model ');
  await input.fill('/skills log');
  await input.press('Enter');
  await expect(input).toHaveValue('/skill:logs ');
  await input.fill('/skill:ng');
  await input.press('Enter');
  await expect(input).toHaveValue('/skill:nginx ');
  expect(turns).toHaveLength(1);
});

test('assistant completes commands and attaches a file without submitting the draft', async ({
  page,
}) => {
  const turns = await openAssistant(page);
  const input = page.locator('.ai-composer textarea');
  await input.fill('/mod');
  await input.press('Tab');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: /mini.*Model profile/ })).toBeVisible();
  await input.fill('/mode ask');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: /Ask Tool permissions/ })).toBeVisible();
  await input.fill('Review @file_read');
  await input.press('Enter');
  await expect(input).toHaveValue('Review ');
  const path = page.getByRole('textbox', { name: 'path', exact: true });
  await path.fill('/etc/example.conf');
  await path.press('Enter');
  await expect(page.locator('.ai-pending-reference')).toHaveCount(1);
  expect(turns).toEqual([]);
  await input.press('Enter');
  await expect.poll(() => turns.length).toBe(1);
  expect(turns[0]).toMatchObject({
    text: 'Review ',
    mode: 'ask',
    references: [{ text: '{"path":"/etc/example.conf"}' }],
  });
});

test('assistant separates the summary and timed tools from the reply', async ({ page }) => {
  await openAssistant(page, 'zh-CN');
  await expect(page.getByText('Checked the service state.')).toBeHidden();
  await page.getByText('思考摘要').click();
  await expect(page.getByText('Checked the service state.')).toBeVisible();
  await expect(page.getByRole('group', { name: '工具调用时间线' }).locator('details')).toHaveCount(
    2,
  );
  await expect(page.getByText('0.42 秒')).toBeVisible();
  await expect(page.getByText('模型用时 1.32 秒')).toBeVisible();
  await expect(page.getByText('No active listeners were reported.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('assistant.png') });
});

test('assistant applies the chosen profile and effort to the next turn', async ({ page }) => {
  const turns = await openAssistant(page);
  await page.getByRole('button', { name: /Model profile/ }).click();
  await page.getByRole('option', { name: /alternate/ }).click();
  await expect(page.getByRole('button', { name: /Reasoning effort/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Model profile/ }).click();
  await page.getByRole('option', { name: /mini/ }).click();
  await page.getByRole('button', { name: /Reasoning effort/ }).click();
  await page.getByRole('option', { name: 'High' }).click();
  const input = page.getByRole('textbox', { name: 'Question to send to AI' });
  await input.fill('Explain');
  await input.press('Enter');
  await expect.poll(() => turns.length).toBe(1);
  expect(turns[0]).toMatchObject({ profile: 'small', effort: 'high', workspace: 'host-a' });
  await expect(page.getByRole('button', { name: /Auto effort/ })).toBeVisible();
});

test('the unconfigured SSH assistant opens settings directly from the toolbar', async ({
  page,
}) => {
  await sshWorkflow(page);
  await page.getByRole('button', { name: 'AI assistant', exact: true }).click();
  await expect(page).toHaveURL(/scene=agent-settings/);
});
