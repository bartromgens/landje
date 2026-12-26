import { expect, test } from '@playwright/test';
import { smokeUser } from './smoke-user';

test('home page shows a healthy backend', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  const health = page.getByTestId('health');
  await expect(health).toContainText('ok');
  await expect(health).not.toContainText('error');
});

test('visitors get no login link, and search engines no index', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('link', { name: 'Home' })).toBeVisible();
  await expect(page.locator('a[href*="login"]')).toHaveCount(0);
});

test('log in and out', { tag: '@smoke' }, async ({ page }) => {
  const { username, password } = smokeUser();
  await page.goto('/login');
  await page.getByLabel('Gebruikersnaam').fill(username);
  await page.getByLabel('Wachtwoord').fill(password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await expect(page.getByTestId('user')).toHaveText(username);

  await page.getByRole('button', { name: 'Uitloggen' }).click();
  await expect(page.getByTestId('user')).toHaveCount(0);
});

test('fits a 360 px wide phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/', '/login']) {
    await page.goto(path);
    await expect(page.locator('mat-card')).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(360);
  }
});
