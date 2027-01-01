import { expect, test } from '@playwright/test';

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a logbook entry can be read, with links to other pages', { tag: '@smoke' }, async ({
    page,
  }) => {
    await page.goto('/logboek');
    await expect(page.getByRole('heading', { level: 1, name: 'Logboek' })).toBeVisible();
    const entries = page.getByRole('main').getByRole('link');

    // There may be no entries yet.
    if (await entries.count()) {
      const title = await entries.first().innerText();
      await entries.first().click();
      await expect(page).toHaveURL(/\/logboek\/[a-z0-9-]+$/);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(page.getByRole('main').locator('time')).toBeVisible();
    }

    await page.getByRole('navigation').getByRole('link', { name: 'Het plan' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Het plan' })).toBeVisible();
    // The colours of the site come from its stylesheet.
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 249, 241)');
  });
});

for (const { path, heading } of [
  { path: '/', heading: 'Landje Beesd' },
  { path: '/plan/water', heading: 'Water en poelen' },
  { path: '/logboek', heading: 'Logboek' },
]) {
  test(`the app shows the text of ${path} once`, { tag: '@smoke' }, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator('app-root router-outlet')).toBeAttached();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('.page-text')).toHaveCount(0);
  });
}
