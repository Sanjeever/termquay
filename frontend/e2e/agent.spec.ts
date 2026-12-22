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
