import { expect, test } from '@playwright/test';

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
