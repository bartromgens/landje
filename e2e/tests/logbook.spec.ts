import { expect, Page, test } from '@playwright/test';

// The layout of "Wanneer ik er was", which only a browser can measure. The visits are made up
// here, so that it does not depend on the content: three years, the first and last day of a
// year, and one without a track.
const dates = ['2026-12-31', '2026-05-08', '2026-01-01', '2025-07-15', '2024-03-02'];
const entries = dates.map((date, i) => ({
  slug: date,
  date,
  title: `Bezoek ${i}`,
  paragraphs: [],
  photos: [],
  map: null,
  minutes: i === 1 ? null : 360,
}));

async function open(page: Page, width: number) {
  await page.route('**/content/logboek.json', (route) => route.fulfill({ json: { entries } }));
  await page.setViewportSize({ width, height: 800 });
  await page.goto('/logboek');
  await expect(page.locator('app-visit-years li')).toHaveCount(3);
}

/** The edges of each element. */
function boxes(page: Page, selector: string) {
  return page.locator(`app-visit-years ${selector}`).evaluateAll((elements) =>
    elements.map((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { left, right, top, bottom };
    }),
  );
}

for (const width of [360, 390]) {
  test(`on a ${width} px wide phone the visit dots use the full width`, async ({ page }) => {
    await open(page, width);
    const [heading] = await boxes(page, 'h2');
    for (const selector of ['.dots', '.axis']) {
      for (const box of await boxes(page, selector)) {
        expect(box.left).toBeCloseTo(heading.left, 0);
        expect(box.right).toBeCloseTo(heading.right, 0);
      }
    }
    // The year on the left and the number of visits on the right, on a line above the dots.
    const [year] = await boxes(page, '.year');
    const [count] = await boxes(page, '.count');
    const [dots] = await boxes(page, '.dots');
    expect(year.left).toBeCloseTo(heading.left, 0);
    expect(count.right).toBeCloseTo(heading.right, 0);
    expect(Math.max(year.bottom, count.bottom)).toBeLessThanOrEqual(dots.top + 0.5);
    // No dot is off the screen, and nothing scrolls sideways.
    for (const dot of await boxes(page, 'circle')) {
      expect(dot.left).toBeGreaterThanOrEqual(0);
      expect(dot.right).toBeLessThanOrEqual(width);
    }
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(width);
  });
}

/** Opens the middle one of three entries, which are long enough to scroll. */
async function openEntry(page: Page, width: number) {
  const long = entries.slice(0, 3).map((entry) => ({
    ...entry,
    paragraphs: Array<string>(30).fill('Een regel over wat ik op het land deed.'),
  }));
  await page.route('**/content/logboek.json', (route) => route.fulfill({ json: { entries: long } }));
  await page.setViewportSize({ width, height: 700 });
  await page.goto(`/logboek/${long[1].slug}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Bezoek 1' })).toBeVisible();
}

test('going on to the next entry starts at its top, and back returns', async ({ page }) => {
  await openEntry(page, 390);
  const scrollTop = () => page.locator('main').evaluate((element) => element.scrollTop);
  const block = page.getByRole('navigation', { name: 'Eerder en later' }).locator('.earlier');
  await block.scrollIntoViewIfNeeded();
  const before = await scrollTop();
  expect(before).toBeGreaterThan(100);

  await block.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bezoek 2' })).toBeInViewport();
  await expect(page).toHaveTitle('Bezoek 2 · Landje Beesd');
  await expect.poll(scrollTop).toBe(0);

  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Bezoek 1' })).toBeAttached();
  await expect.poll(scrollTop).toBe(before);
});

for (const width of [360, 390, 1280]) {
  test(`the ways to other entries fit at ${width} px`, async ({ page }) => {
    await openEntry(page, width);
    const box = async (selector: string) =>
      (await page.locator(`app-log-entry ${selector}`).boundingBox())!;
    const pill = await box('.pill');
    const older = await box('.arrows a >> nth=0');
    const newer = await box('.arrows a >> nth=1');
    for (const arrow of [older, newer]) {
      expect(arrow.width).toBeGreaterThanOrEqual(44);
      expect(arrow.height).toBeGreaterThanOrEqual(44);
      // On one line with the pill.
      expect(arrow.y).toBeLessThan(pill.y + pill.height);
    }
    const earlier = await box('.earlier');
    const later = await box('.later');
    expect(later.y).toBeCloseTo(earlier.y, 0);
    expect(later.x).toBeGreaterThan(earlier.x + earlier.width);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(width);

    // At the newest entry the arrow that is left has not moved.
    await page.locator('app-log-entry .arrows a >> nth=1').click();
    await expect(page.locator('app-log-entry .arrows a')).toHaveCount(1);
    expect((await box('.arrows a')).x).toBeCloseTo(older.x, 0);
  });
}

for (const width of [360, 1280]) {
  test(`the month lines match the month names at ${width} px`, async ({ page }) => {
    await open(page, width);
    const names = await boxes(page, '.axis > span');
    const lines = await boxes(page, 'li:first-child line');
    expect(lines).toHaveLength(11);
    lines.forEach((line, i) => {
      expect(Math.abs((line.left + line.right) / 2 - names[i].right)).toBeLessThan(1);
    });
  });
}
