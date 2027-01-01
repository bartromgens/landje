import { expect, Page, test } from '@playwright/test';

// The layout of the photos of a logbook entry, which only a browser can measure. The content is
// made up here: lying and standing photos, served as drawings of the same shape.
const shapes = [
  [1440, 1080],
  [1440, 1920],
  [1440, 1080],
  [1440, 1920],
  [1440, 1080],
];

const photos = shapes.map(([width, height], i) => ({
  id: `p${i}`,
  caption: `Foto nummer ${i}`,
  alt: '',
  date: '2026-04-24',
  location: null,
  in_album: true,
  color: '#6a7b3c',
  images: [{ file: `p${i}.webp`, width, height }],
}));

async function open(page: Page, path: string, width: number, count = 5) {
  await page.route('**/content/photos.json', (route) =>
    route.fulfill({ json: { photos, home: { overview: null, highlights: [] } } }),
  );
  const entry = {
    slug: 'test',
    date: '2026-04-24',
    title: 'Zeisen',
    paragraphs: ['Ik heb een stuk gezeist.'],
    photos: photos.slice(0, count).map((photo) => photo.id),
    map: null,
  };
  await page.route('**/content/logboek.json', (route) => route.fulfill({ json: { entries: [entry] } }));
  await page.route('**/content/photos/*.webp', (route) => {
    const [w, h] = shapes[Number(/p(\d)\.webp/.exec(route.request().url())![1])];
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"/>`,
    });
  });
  await page.setViewportSize({ width, height: 800 });
  await page.goto(path);
}

function boxes(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );
}

/** Each photo in its own shape, with its caption directly below it. */
async function expectWhole(page: Page, count = 5) {
  await expect(page.locator('app-photo-grid img')).toHaveCount(count);
  const images = await boxes(page, 'app-photo-grid img');
  const captions = await boxes(page, 'app-photo-grid .caption');
  images.forEach((image, i) => {
    expect(image.width / image.height).toBeCloseTo(shapes[i][0] / shapes[i][1], 2);
    expect(captions[i].y).toBeCloseTo(image.y + image.height, 0);
    expect(captions[i].x).toBeCloseTo(image.x, 0);
  });
  return images;
}

for (const width of [360, 390]) {
  test(`an entry shows whole photos below each other at ${width} px`, async ({ page }) => {
    await open(page, '/logboek/test', width);
    const images = await expectWhole(page);
    images.forEach((image, i) => {
      expect(image.x).toBeCloseTo(16, 0);
      expect(image.width).toBeCloseTo(width - 32, 0);
      if (i) expect(image.y).toBeGreaterThan(images[i - 1].y + images[i - 1].height);
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

for (const width of [768, 1280]) {
  test(`an entry shows whole photos two by two at ${width} px`, async ({ page }) => {
    await open(page, '/logboek/test', width);
    const images = await expectWhole(page);
    const [first, second, third, , last] = images;
    for (const image of images) {
      expect(image.width).toBeCloseTo(first.width, 0);
    }
    expect(second.y).toBeCloseTo(first.y, 0);
    expect(second.x).toBeCloseTo(first.x + first.width + 16, 0);
    expect(third.y).toBeGreaterThan(second.y + second.height);
    expect(last.x).toBeCloseTo(first.x, 0);
    // The text keeps its width; on a wide screen the photos are wider.
    const [text] = await boxes(page, 'app-log-entry h1');
    expect(text.width).toBeLessThanOrEqual(720);
    if (width === 1280) {
      expect(second.x + second.width - first.x).toBeCloseTo(1000, -1);
      expect(text.width).toBeCloseTo(720, 0);
    }
  });

  test(`a single photo in an entry is centered at ${width} px`, async ({ page }) => {
    await open(page, '/logboek/test', width, 1);
    const [image] = await expectWhole(page, 1);
    const [grid] = await boxes(page, 'app-photo-grid');
    expect(image.x + image.width / 2).toBeCloseTo(grid.x + grid.width / 2, 0);
    expect(image.width).toBeCloseTo((Math.min(grid.width, 1032) - 48) / 2, 0);
  });
}

test('the album still shows squares', async ({ page }) => {
  await open(page, '/fotos', 390);
  await expect(page.locator('app-photo-grid img')).toHaveCount(5);
  for (const image of await boxes(page, 'app-photo-grid img')) {
    expect(image.height).toBeCloseTo(image.width, 0);
  }
});

test('tapping a photo of an entry opens that photo, in the order of the entry', async ({ page }) => {
  await open(page, '/logboek/test', 390);
  await page.locator('app-photo-grid button').nth(1).click();
  const viewer = page.locator('app-photo-viewer');
  await expect(viewer.getByText('Foto nummer 1')).toBeVisible();
  await viewer.getByRole('button', { name: 'Volgende foto' }).click();
  await expect(viewer.getByText('Foto nummer 2')).toBeVisible();
});
