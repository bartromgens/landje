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
