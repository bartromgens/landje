import { expect, type Page, test } from '@playwright/test';

const GOOGLE = /^https?:\/\/([^/]+\.)?(googleapis|gstatic)\.com\//;

/** The families of which the browser has loaded a file. */
const loadedFonts = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    const loaded = [...document.fonts].filter((font) => font.status === 'loaded');
    return [...new Set(loaded.map((font) => font.family.replace(/"/g, '')))].sort();
  });

test('pages take their fonts from the site, and ask Google for nothing', { tag: '@smoke' }, async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  for (const path of ['/', '/fotos', '/plan']) {
    await page.goto(path);
    await expect(page.locator('main h1')).toBeVisible();
    if (path === '/fotos') {
      await page.locator('app-photo-grid').getByRole('button').first().click();
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Sluiten' }).locator('svg')).toBeVisible();
    }
    await page.waitForLoadState('networkidle');
    await expect.poll(() => loadedFonts(page), path).toEqual(['Nunito Sans', 'Young Serif']);
  }
  expect(requests.filter((url) => GOOGLE.test(url))).toEqual([]);
});

test('the home page preloads two fonts, and uses them', { tag: '@smoke' }, async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.waitForLoadState('networkidle');

  const preloads = await page
    .locator('link[rel="preload"][as="font"]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  expect(preloads).toHaveLength(2);
  for (const url of preloads) {
    // Once: the styles use the preloaded file instead of asking for it again.
    expect(requests.filter((request) => request === url)).toHaveLength(1);
    const response = await page.request.get(url);
    expect(response.headers()['cache-control']).toContain('immutable');
  }
});

test('the menu icon shows without Google', async ({ page }) => {
  await page.route(GOOGLE, (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  await expect(menu.locator('svg')).toBeVisible();
  await expect(menu).toHaveText('');
  expect(await menu.locator('svg').boundingBox()).toMatchObject({ width: 24, height: 24 });
});

test('the licences of the fonts come with them', async ({ request }) => {
  for (const font of ['nunito-sans', 'young-serif']) {
    const response = await request.get(`/licenses/${font}/LICENSE`);
    expect(await response.text()).toContain('SIL OPEN FONT LICENSE');
  }
});
