import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('a group opens at its address, which follows the visitor', async ({ page }) => {
  // Somewhere to go back to.
  await page.goto('/');
  await page.goto('/bewoners/amfibieen');
  const amphibians = page.getByRole('heading', { level: 2, name: 'Amfibieën' });
  await expect(amphibians).toBeInViewport();

  const overview = page.getByRole('navigation', { name: 'Groepen' });
  const up = page.getByRole('button', { name: 'Naar boven' });
  await expect(overview).not.toBeInViewport();
  await up.click();
  await expect(page).toHaveURL('/bewoners');
  await expect(overview).toBeFocused();
  await expect(overview).toBeInViewport();
  await expect(up).toBeHidden();

  await overview.getByRole('link', { name: /^Libellen/ }).click();
  await expect(page).toHaveURL('/bewoners/libellen');
  await expect(page.getByRole('heading', { level: 2, name: 'Libellen' })).toBeInViewport();

  // Scrolling by hand to another group changes the address too. The wheel is the hand.
  await page.mouse.wheel(0, 1);
  await page.getByRole('heading', { level: 2, name: 'Sprinkhanen' }).evaluate((heading) => heading.scrollIntoView());
  await expect(page).toHaveURL('/bewoners/sprinkhanen');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://landjebeesd.nl/bewoners');

  await page.goBack();
  await expect(page).toHaveURL('/');
});

test('going back from another page returns to where the visitor was', async ({ page }) => {
  await page.goto('/bewoners');
  await expect(page.locator('app-residents .cards h3').first()).toBeVisible();
  const main = page.locator('main');
  await page.getByRole('heading', { level: 2, name: 'Libellen' }).evaluate((heading) => heading.scrollIntoView());
  await expect(page).toHaveURL('/bewoners/libellen');
  const position = await main.evaluate((element) => element.scrollTop);

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: "Foto's" }).click();
  await expect(page.getByRole('heading', { level: 1, name: "Foto's" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/bewoners/libellen');
  await expect.poll(() => main.evaluate((element) => element.scrollTop)).toBe(position);
});

test('the link of a group can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/bewoners');
  await page.getByRole('button', { name: 'Link naar Vlinders delen' }).click();
  await expect(page.getByText('Link gekopieerd')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/bewoners\/vlinders$/);
});

test('the tiles stand two and three next to each other, about 72 px high', async ({ page }) => {
  for (const [width, columns] of [
    [360, 2],
    [768, 2],
    [800, 3],
    [1280, 3],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/bewoners');
    const tiles = page.getByRole('navigation', { name: 'Groepen' }).getByRole('link');
    await expect(tiles.first()).toBeVisible();
    const boxes = await Promise.all((await tiles.all()).map((tile) => tile.boundingBox()));
    expect(boxes.filter((box) => box!.y === boxes[0]!.y)).toHaveLength(columns);
    for (const box of boxes) {
      expect(box!.height).toBeLessThanOrEqual(76);
    }
  }
});
