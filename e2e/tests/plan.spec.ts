import { expect, test } from '@playwright/test';

for (const width of [360, 390, 768, 1280]) {
  test(`the height profile is readable at ${width} px wide`, async ({ page }, testInfo) => {
    // Tall, because the page scrolls inside <main>: the screenshot then holds the whole part.
    await page.setViewportSize({ width, height: 2400 });
    await page.goto('/plan/hoogte');
    const profile = page.locator('app-height-profile');
    await expect(profile.locator('svg')).toHaveCount(3);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    // No two names or labels on top of each other, and none cut off by the edge of its drawing.
    const problems = await profile.locator('svg').evaluateAll((drawings) =>
      drawings.flatMap((drawing) => {
        const edge = drawing.getBoundingClientRect();
        const boxes = Array.from(drawing.querySelectorAll('text'), (text) => ({
          name: text.textContent.trim(),
          box: text.getBoundingClientRect(),
        }));
        return boxes.flatMap(({ name, box }, i) => [
          ...(box.left < edge.left - 1 || box.right > edge.right + 1 || box.top < edge.top - 1
            ? [`${name} is cut off`]
            : []),
          ...boxes
            .slice(i + 1)
            .filter(
              (other) =>
                Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left) > 0.5 &&
                Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top) > 0.5,
            )
            .map((other) => `${name} overlaps ${other.name}`),
        ]);
      }),
    );
    expect(problems).toEqual([]);
    await profile.screenshot({ path: testInfo.outputPath(`height-profile-${width}.png`) });
  });
}

for (const width of [360, 390, 768, 1280]) {
  test(`the height section on the plan is short at ${width} px wide`, async ({ page }, testInfo) => {
    // Tall, so that the screenshot also holds the sections before and after it.
    await page.setViewportSize({ width, height: 2400 });
    await page.goto('/plan');
    const section = page.locator('app-plan section.height');
    const drawing = section.locator('svg');
    await expect(drawing).toHaveCount(1);
    await expect(page.locator('app-plan > section img')).not.toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    // The drawing takes the place of a photo: as wide, and about as high.
    const photo = (await page.locator('app-plan > section .frame').first().boundingBox())!;
    const box = (await section.locator('figure').boundingBox())!;
    expect(box.width).toBeCloseTo(photo.width, 0);
    expect(Math.abs(box.height - photo.height)).toBeLessThan(photo.height * 0.1);

    // Plant names of at least 12 px.
    const smallest = await drawing.evaluate((svg: SVGSVGElement) => {
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      return scale * parseFloat(getComputedStyle(svg).fontSize);
    });
    expect(smallest).toBeGreaterThanOrEqual(12);

    // The part of the page around the section, which scrolls inside <main>.
    await section.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: testInfo.outputPath(`plan-height-${width}.png`) });
  });
}

for (const [width, height] of [
  [1920, 1080],
  [1366, 650],
  [390, 844],
]) {
  test(`the land from above and its slider fit on a ${width} by ${height} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/plan');
    // The goal comes first, the land from above right after it.
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(/^Het doel/);
    await expect(page.getByRole('heading', { level: 2 }).nth(1)).toHaveText('Het land van boven');

    const picture = page.getByTestId('picture');
    const slider = page.getByRole('slider', { name: 'Schuif tussen de luchtfoto en de hoogtekaart' });
    await expect(picture).toBeVisible();
    // The photo of the goal comes in above, and moves the rest down.
    await expect(page.locator('app-plan > section img')).not.toHaveCount(0);
    // With the picture at the top of the page, just below the toolbar, the slider is on the screen too.
    await picture.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    // Not exactly 1: the picture can start and end on a fraction of a pixel.
    await expect(picture).toBeInViewport({ ratio: 0.99 });
    await expect(slider).toBeInViewport({ ratio: 0.99 });

    const box = (await picture.boundingBox())!;
    const sliderBox = (await slider.boundingBox())!;
    expect(box.height).toBeLessThanOrEqual(height * 0.65 + 1);
    if (width >= 800) {
      expect(box.width).toBeLessThanOrEqual(420);
      expect(sliderBox.x + sliderBox.width).toBeLessThan(box.x);
    } else {
      // Centred, with the slider directly below it.
      expect(box.x + box.width / 2).toBeCloseTo(width / 2, -1);
      expect(sliderBox.y - (box.y + box.height)).toBeGreaterThanOrEqual(0);
      expect(sliderBox.y - (box.y + box.height)).toBeLessThan(32);
    }
  });
}
