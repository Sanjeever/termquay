import { expect, test } from '@playwright/test';

test('Pi model suggestions preserve the chosen endpoint and separate new credentials', async ({
  page,
}) => {
  const endpoint = 'https://example.invalid/custom';
  await page.route('**/wails/runtime*', async (route) => {
    const id = route.request().postDataJSON()?.args?.methodID;
    let value: unknown = null;
    if (id === 3529512205)
      value = {
        enabled: true,
        protocol: 'responses',
        endpoint,
        model: 'deployment',
        has_api_key: true,
        confirm_exec: true,
      };
    if (id === 1470321898)
      value = [
        {
          provider: 'sample',
          model: 'sample-01',
          protocol: 'responses',
          reasoning: true,
          context_window: 16000,
        },
      ];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(value),
    });
  });
  await page.goto('/e2e/workflow.html?scene=agent-settings');
  await page.getByRole('button', { name: /Pi model catalog/ }).click();
  await page.getByRole('option', { name: 'sample', exact: true }).click();
  await page.getByRole('button', { name: /Model name/ }).click();
  await page.getByRole('option', { name: 'sample-01' }).click();
  await expect(page.getByRole('textbox', { name: 'Model name' })).toHaveValue('sample-01');
  await expect(page.getByRole('textbox', { name: 'Request URL' })).toHaveValue(endpoint);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'New profile' }).click();
  await expect(page.getByRole('textbox', { name: 'Request URL' })).toHaveValue('');
  await expect(page.getByPlaceholder('Saved; leave blank to keep')).toHaveCount(0);
});

test('an investigation only compares reviewed host results after explicit approval', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 650 });
  const calls: unknown[] = [];
  const jobs: unknown[] = [];
  await page.route('**/wails/runtime*', async (route) => {
    const request = route.request().postDataJSON()?.args;
    let result: unknown = null;
    if (request?.methodID === 3529512205) result = { enabled: true, model: 'sample' };
    if (request?.methodID === 2148063760) result = jobs;
    if (request?.methodID === 3119215703) {
      calls.push(request.args);
      const compared = request.args[4];
      result = {
        id: 'job-a',
        prompt: 'Compare the hosts',
        model: 'sample',
        endpoint: 'https://example.invalid',
        created_at: 1000,
        state: compared ? 'complete' : 'review',
        report: compared ? 'Verified report' : '',
        steps: ['Alpha', 'Beta'].map((target) => ({
          target,
          conversation_id: target,
          state: 'complete',
          result: 'Evidence from ' + target,
        })),
      };
      jobs[0] = result;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(result),
    });
  });
  await page.goto('/e2e/workflow.html?scene=agent');
  await page.getByRole('textbox', { name: 'Investigation question' }).fill('Compare the hosts');
  await page.getByRole('checkbox', { name: /Alpha/ }).check();
  await page.getByRole('checkbox', { name: /Beta/ }).check();
  await page.getByRole('button', { name: 'Start read-only investigation' }).click();
  await expect(page.getByText('Evidence from Alpha')).toBeVisible();
  await expect(page.getByText('Evidence from Beta')).toBeVisible();
  expect(calls).toEqual([['', 'Compare the hosts', '', ['one', 'two'], false]]);
  await page.getByRole('button', { name: 'Send results for comparison' }).click();
  await expect(page.getByText('Verified report')).toBeVisible();
  expect(calls[1]).toEqual(['job-a', '', '', [], true]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
