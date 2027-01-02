import { expect, test } from '@playwright/test';

// Made-up photos, so the test does not depend on the content of the site.
const photo = (id: string, caption: string) => ({
  id,
  caption,
  alt: '',
  date: null,
  location: null,
  in_album: true,
  images: [{ file: `${id}-480.webp`, width: 480, height: 360 }],
});

test.beforeEach(async ({ page }) => {
  await page.route('**/content/photos.json', (route) =>
    route.fulfill({
      json: {
        photos: [photo('a', 'Overzicht'), photo('b', 'Bloem'), photo('c', 'Kikker')],
        home: { overview: 'a', highlights: ['c', 'b'] },
      },
    }),
  );
  await page.route('**/content/photos/*.webp', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#7a9a5a"/></svg>',
    }),
  );
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
});

test('a highlight opens full screen and closes again, by touch and keyboard', async ({ page }) => {
  const highlights = page.getByTestId('highlights').getByRole('button');
  await expect(highlights).toHaveCount(2);
  await highlights.first().click();
  const viewer = page.getByRole('dialog', { name: 'Foto bekijken' });
  await expect(viewer.getByRole('img', { name: 'Kikker' })).toBeVisible();
  const box = await viewer.boundingBox();
  expect(box).toMatchObject({ x: 0, y: 0, width: 360, height: 740 });
  await viewer.getByRole('button', { name: 'Sluiten' }).click();
  await expect(viewer).toHaveCount(0);

  await highlights.last().focus();
  await page.keyboard.press('Enter');
  await expect(viewer.getByRole('img', { name: 'Bloem' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(viewer.getByRole('img', { name: 'Kikker' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(highlights.last()).toBeFocused();
});

test('home with photos fits a 360 px wide phone', async ({ page }) => {
  await expect(page.getByTestId('overview')).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

for (const width of [360, 390]) {
  test(`the four outlined pills show below the large photo at ${width} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    const links = page.getByRole('navigation', { name: 'Meer op de site' }).getByRole('link');
    await expect(links).toHaveText(["Foto's", 'Logboek', 'Wie woont hier', 'Het plan']);
    for (const link of await links.all()) {
      await expect(link).toBeInViewport({ ratio: 1 });
      await expect(link).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    // Two lines are fine, with the same space between them as between the pills.
    const boxes = await Promise.all((await links.all()).map(async (link) => (await link.boundingBox())!));
    for (const [i, box] of boxes.entries()) {
      const previous = boxes[i - 1];
      if (!previous) continue;
      const sameLine = Math.abs(box.y - previous.y) < 1;
      const gap = sameLine ? box.x - (previous.x + previous.width) : box.y - (previous.y + previous.height);
      expect(Math.abs(gap - 8)).toBeLessThanOrEqual(1);
    }

    const header = (await page.locator('header').boundingBox())!;
    const text = (await page.locator('section.text p').first().boundingBox())!;
    const above = boxes[0]!.y - (header.y + header.height);
    const below = text.y - (boxes[3]!.y + boxes[3]!.height);
    expect(Math.abs(above - below)).toBeLessThanOrEqual(1);
    await testInfo.attach(`home-${width}`, { body: await page.screenshot(), contentType: 'image/png' });
  });
}

test('the large photo leaves the pills and the start of the text on a 360 x 634 phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 634 });
  const links = page.getByRole('navigation', { name: 'Meer op de site' }).getByRole('link');
  await expect(links).toHaveCount(4);
  for (const link of await links.all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
  }
  const paragraph = page.locator('section.text p').first();
  const text = (await paragraph.boundingBox())!;
  const lineHeight = await paragraph.evaluate((element) => parseFloat(getComputedStyle(element).lineHeight));
  // At least the top half of the first line.
  expect(text.y + lineHeight / 2).toBeLessThanOrEqual(634);
});

for (const { width, height, share } of [
  { width: 360, height: 634, share: 0.66 },
  { width: 740, height: 360, share: 0.66 },
  { width: 768, height: 1024, share: 0.74 },
  { width: 1280, height: 800, share: 0.74 },
]) {
  test(`the large photo has its height before it loads at ${width} x ${height}`, async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/content/photos/*.webp', async (route) => {
      await held;
      await route.fallback();
    });
    await page.setViewportSize({ width, height });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const frame = page.locator('header .frame');
    const overview = page.getByTestId('overview');
    await expect(overview).toBeAttached();
    await expect(overview).toHaveJSProperty('complete', false);
    const before = (await frame.boundingBox())!;
    expect(Math.abs(before.height - share * height)).toBeLessThanOrEqual(1);
    release();
    await expect(overview).toHaveJSProperty('complete', true);
    expect((await frame.boundingBox())!.height).toBe(before.height);

    // The whole title is on the photo, also on a low screen.
    const title = (await page.getByRole('heading', { level: 1, name: 'Landje Beesd' }).boundingBox())!;
    expect(title.y).toBeGreaterThanOrEqual(before.y);
    expect(title.y + title.height).toBeLessThanOrEqual(before.y + before.height + 1);
  });
}

test('a pill opens its page by keyboard', async ({ page }) => {
  await page.getByRole('navigation', { name: 'Meer op de site' }).getByRole('link').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: "Foto's" })).toBeVisible();
});

test('the album block is a wide link, and a highlight swipes through all highlights', async ({ page }) => {
  const album = page.getByTestId('album');
  await expect(album).toBeVisible();
  const box = (await album.boundingBox())!;
  expect(box.width).toBeGreaterThan(300);
  await page.getByTestId('highlights').getByRole('button').last().click();
  const viewer = page.getByRole('dialog', { name: 'Foto bekijken' });
  await viewer.press('ArrowLeft');
  await expect(viewer.getByRole('img', { name: 'Kikker' })).toBeVisible();
});

test('the gallery shows all photos, starting at the top', async ({ page }) => {
  await page.getByTestId('highlights').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: "Foto's" }).click();
  await expect(page.getByRole('heading', { level: 1, name: "Foto's" })).toBeInViewport();
  await expect(page.locator('app-photo-grid').getByRole('button')).toHaveCount(3);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test('going back returns to the same spot, and forward too', async ({ page }) => {
  const content = page.locator('main');
  const scrollTop = () => content.evaluate((element) => element.scrollTop);
  await page.getByTestId('highlights').scrollIntoViewIfNeeded();
  const before = await scrollTop();
  expect(before).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: "Foto's" }).click();
  await expect(page.getByRole('heading', { level: 1, name: "Foto's" })).toBeVisible();
  await expect.poll(scrollTop).toBe(0);
  await page.goBack();
  await expect(page.getByTestId('overview')).toBeAttached();
  await expect.poll(scrollTop).toBe(before);
  await page.goForward();
  await expect.poll(scrollTop).toBe(0);
  await page.goBack();
  await expect.poll(scrollTop).toBe(before);
});

const latestEntry = (photos: string[]) => ({
  entries: [
    {
      slug: 'test',
      date: '2026-05-01',
      title: 'Een logboekregel met een titel die best lang is',
      paragraphs: [],
      photos,
      map: null,
    },
  ],
});

for (const size of [
  { width: 360, height: 740 },
  { width: 1300, height: 900 },
]) {
  test(`the photo in the latest entry stays clear of the text at ${size.width} px`, async ({ page }) => {
    await page.route('**/content/logboek.json', (route) => route.fulfill({ json: latestEntry(['a']) }));
    await page.setViewportSize(size);
    await page.goto('/');
    const block = page.getByTestId('latest');
    await block.scrollIntoViewIfNeeded();
    const image = block.getByRole('img');
    await expect(image).toBeVisible();
    await expect.poll(async () => (await image.boundingBox())?.height ?? 0).toBeGreaterThan(0);
    const heading = (await block.getByRole('heading').boundingBox())!;
    const more = (await block.getByRole('link', { name: 'Naar het logboek' }).boundingBox())!;
    const photo = (await image.boundingBox())!;
    expect(photo.y).toBeGreaterThanOrEqual(heading.y + heading.height + 15);
    expect(photo.y + photo.height + 15).toBeLessThanOrEqual(more.y);
  });
}

test('the latest entry without a photo shows its text', async ({ page }) => {
  await page.route('**/content/logboek.json', (route) => route.fulfill({ json: latestEntry([]) }));
  await page.setViewportSize({ width: 1300, height: 900 });
  await page.goto('/');
  const block = page.getByTestId('latest');
  await expect(block.getByRole('img')).toHaveCount(0);
  await expect(block.getByRole('link', { name: 'Naar het logboek' })).toBeVisible();
});

for (const width of [360, 390, 768, 1280]) {
  test(`the block "Wie woont hier" ends the home page at ${width} px`, async ({ page }, testInfo) => {
    await page.route('**/content/photos.json', (route) =>
      route.fulfill({
        json: {
          photos: ['a', 'b', 'c', 'd'].map((id) => photo(id, `Foto ${id}`)),
          home: { overview: 'a', highlights: ['a', 'b'], residents: ['d', 'c', 'b', 'a'], species: 87 },
        },
      }),
    );
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const block = page.getByTestId('residents');
    await expect(block).toContainText('87 soorten die ik op het land heb gezien');
    await block.scrollIntoViewIfNeeded();
    const images = block.locator('img');
    await expect(images).toHaveCount(4);
    for (const image of await images.all()) {
      await expect(image).toHaveJSProperty('complete', true);
      await expect(image).toHaveCSS('opacity', '1');
      const box = (await image.boundingBox())!;
      expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await testInfo.attach(`home-lower-${width}`, { body: await page.screenshot(), contentType: 'image/png' });
    await block.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Wie woont hier' })).toBeVisible();
  });
}
