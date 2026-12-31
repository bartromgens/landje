import { expect, test } from '@playwright/test';

// No page.route here: intercepting requests turns the cache of the browser off.
test('home asks for the overview photo and the photo data once', { tag: '@smoke' }, async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const once = (url: string) => requests.filter((request) => request === url).length;

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Landje Beesd' })).toBeVisible();
  const data = new URL('/content/photos.json', page.url()).href;
  const overview = page.getByTestId('overview');
  // Without an overview photo there is nothing to preload.
  const preload = page.locator('link[rel="preload"][as="image"]');
  if ((await preload.count()) === 0) {
    return;
  }
  await expect.poll(() => overview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.waitForLoadState('networkidle');

  const shown = await overview.evaluate((img: HTMLImageElement) => img.currentSrc);
  expect(once(shown)).toBe(1);
  expect(once(data)).toBe(1);
  // No other size of it either: the preload chose the same one as the page.
  const photo = shown.slice(0, shown.lastIndexOf('-') + 1);
  expect(requests.filter((request) => request.startsWith(photo))).toEqual([shown]);
});

test('a photo fades in the first time, and not from the cache', async ({ page }) => {
  await page.goto('/fotos');
  const photo = page.locator('app-photo-grid img').first();
  await expect(page.getByRole('heading', { level: 1, name: "Foto's" })).toBeVisible();
  if ((await photo.count()) === 0) {
    return;
  }
  await expect(photo).toHaveClass('fade-in');

  await page.reload();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(photo).not.toHaveClass(/loading|fade-in/);
});
