import { expect, test } from '@playwright/test';
import { smokeUser } from './smoke-user';

test('home shows the title and text', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Landje Beesd' })).toBeVisible();
  await expect(page.getByText('Ik graaf poelen voor kikkers en libellen.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('home links to the photos and the other pages on a phone', { tag: '@smoke' }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const pills = page.getByRole('navigation', { name: 'Meer op de site' });
  for (const name of ["Foto's", 'Logboek', 'Wie woont hier', 'Het plan']) {
    await expect(pills.getByRole('link', { name })).toBeInViewport();
  }
  await expect(page.getByTestId('album')).toHaveAttribute('href', '/fotos');
  await expect(page.getByTestId('residents')).toHaveAttribute('href', '/bewoners');

  await pills.getByRole('link', { name: 'Logboek' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Logboek' })).toBeVisible();
  await page.goto('/');
  await page.getByTestId('album').click();
  await expect(page.getByRole('heading', { level: 1, name: "Foto's" })).toBeVisible();
  await page.goto('/');
  await page.getByTestId('residents').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Wie woont hier' })).toBeVisible();
});

test('home has no pills where the toolbar shows the links', { tag: '@smoke' }, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Meer op de site' })).toBeHidden();
  await expect(page.locator('mat-toolbar').getByRole('link', { name: "Foto's" })).toBeVisible();
});

test('the toolbar leads to each page, shows the current one, and leads home', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  const toolbar = page.locator('mat-toolbar');
  const plan = toolbar.getByRole('link', { name: 'Het plan' });
  const gallery = toolbar.getByRole('link', { name: "Foto's" });
  await expect(toolbar.getByRole('button', { name: 'Menu' })).toBeHidden();
  await expect(toolbar.locator('[aria-current]')).toHaveCount(0);
  await expect(toolbar.getByRole('navigation').getByRole('link')).toHaveText(["Foto's", 'Logboek', 'Wie woont hier', 'Het plan', 'Achtergrond']);

  await gallery.click();
  await expect(page.getByRole('heading', { level: 1, name: "Foto's" })).toBeVisible();
  await expect(gallery).toHaveAttribute('aria-current', 'page');
  await expect(plan).not.toHaveAttribute('aria-current');

  // A page below the plan still belongs to the plan.
  await page.goto('/plan/water');
  await expect(plan).toHaveAttribute('aria-current', 'page');

  await toolbar.getByRole('link', { name: 'Landje Beesd' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Landje Beesd' })).toBeVisible();
  await expect(page).toHaveURL('/');
});

test('the plan opens from the menu on a phone', { tag: '@smoke' }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.locator('mat-toolbar').getByRole('link', { name: 'Het plan' })).toBeHidden();
  const menu = page.getByRole('button', { name: 'Menu' });
  // At the right edge, and the menu opens within the screen.
  const box = (await menu.boundingBox())!;
  expect(box.x + box.width).toBeGreaterThan(330);
  await menu.click();
  await expect(page.getByRole('menu')).toBeInViewport({ ratio: 1 });
  await page.getByRole('menuitem', { name: 'Het plan' }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Het plan' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Poelen graven' })).toBeVisible();
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Het plan' })).toHaveAttribute('aria-current', 'page');
  // The menu takes focus just after it opens; an Escape before that loses the focus.
  await expect(page.getByRole('menu').locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the pages below the plan open from the menu on a phone', { tag: '@smoke' }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/plan');
  // On the plan itself the pills are there, without the one for the plan.
  const pills = page.getByRole('navigation', { name: "Pagina's over het plan" });
  await expect(pills.getByRole('link')).toHaveText(['Beheerplan', 'Bodem', 'Water en poelen', 'Hoogte en planten']);

  const button = page.getByRole('button', { name: 'Menu' });
  await button.click();
  const items = page.getByRole('menuitem');
  await expect(items).toHaveCount(9);
  await expect(items).toHaveText(["Foto's", 'Logboek', 'Wie woont hier', 'Het plan', 'Beheerplan', 'Bodem', 'Water en poelen', 'Hoogte en planten', 'Achtergrond']);
  for (const item of await items.all()) {
    await expect(item).toBeInViewport({ ratio: 1 });
    // The menu grows to full size while it opens, so wait for the item to get there.
    await expect.poll(async () => (await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  // All of them fit: there is nothing to scroll in the menu.
  const overflow = await page.getByRole('menu').evaluate((menu) => menu.scrollHeight - menu.clientHeight);
  expect(overflow).toBeLessThanOrEqual(0);

  const group = page.getByRole('group', { name: 'Het plan' });
  await group.getByRole('menuitem', { name: 'Water en poelen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Water en poelen' })).toBeVisible();
  // No pills on a phone on the pages below the plan.
  await expect(pills).toBeHidden();
  await button.click();
  await expect(page.locator('[role="menu"] [aria-current="page"]')).toHaveText(['Water en poelen']);
});

test('the pages below the plan have pills on a wide screen', { tag: '@smoke' }, async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto('/plan');
  const pills = page.getByRole('navigation', { name: "Pagina's over het plan" });
  const names = ['Het plan', 'Beheerplan', 'Bodem', 'Water en poelen', 'Hoogte en planten'];
  for (const name of names.slice(1).concat('Het plan')) {
    await pills.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^${name}`) })).toBeVisible();
    await expect(pills.getByRole('link')).toHaveText(names);
    await expect(pills.locator('[aria-current="page"]')).toHaveText([name]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
    // <main> is what scrolls, so also that must not scroll sideways.
    expect(await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('the menu scrolls on a low phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('menu')).toBeInViewport({ ratio: 1 });
  const last = page.getByRole('menuitem', { name: 'Achtergrond' });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
});

test('the management plan opens from the plan, and its links work', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/plan');
  const pills = page.getByRole('navigation', { name: "Pagina's over het plan" });
  await pills.getByRole('link', { name: 'Beheerplan' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Beheerplan/ })).toBeVisible();
  await expect(page.getByRole('table').first()).toBeVisible();
  await expect(page.getByText('[BART:')).toHaveCount(0);

  const contents = page.getByRole('navigation', { name: 'Inhoud' });
  await contents.getByRole('link').last().click();
  await expect(page.getByRole('heading', { level: 2 }).last()).toBeInViewport();

  // A link in the text itself, not the pill.
  await page.locator('app-doc-page .text a[href="/plan/water"]').first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Water en poelen' })).toBeInViewport();
  await page.goto('/plan/bodem');
  await expect(page.getByRole('heading', { level: 1, name: 'Bodem' })).toBeVisible();
});

test('the plan shows the land from above, and the slider and trees work', { tag: '@smoke' }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/plan');
  await expect(page.getByRole('heading', { level: 2, name: 'Het land van boven' })).toBeVisible();
  const aerial = page.getByRole('img', { name: /^Luchtfoto van het land/ });
  const height = page.getByRole('img', { name: /^Hoogtekaart/ });
  await expect(aerial).toBeVisible();
  await expect(height).toBeVisible();
  // Both pictures really loaded, in the same size. A picture that is still loading is visible too.
  for (const image of [aerial, height]) {
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  expect((await aerial.boundingBox())!.height).toBeCloseTo((await height.boundingBox())!.height, 0);

  const slider = page.getByRole('slider', { name: 'Schuif tussen de luchtfoto en de hoogtekaart' });
  await expect(slider).toHaveValue('50');
  await slider.focus();
  await page.keyboard.press('End');
  await expect(slider).toHaveValue('100');

  const trees = page.getByRole('checkbox', { name: 'Bomen' });
  await expect(trees).not.toBeChecked();
  await expect(page.getByRole('img', { name: /^De bomen/ })).toHaveCount(0);
  await trees.check();
  await expect(page.getByRole('img', { name: /^De bomen/ })).toHaveCount(1);
  const credit = page.locator('app-land-from-above').getByRole('link', { name: 'AHN' });
  await expect(credit).toHaveAttribute('href', 'https://www.ahn.nl');
  await expect(page.getByRole('heading', { level: 2, name: 'Een paar decimeter maakt het verschil' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Eén greppel van dichtbij/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Doorsnede van A naar B/ })).toHaveCount(0);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test('the page on height and plants opens from the plan', { tag: '@smoke' }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/plan');
  await page.getByRole('link', { name: 'Bekijk het hoogteprofiel' }).click();
  await expect(page).toHaveURL('/plan/hoogte');
  await expect(page.getByRole('heading', { level: 1, name: 'Hoogte en planten' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Het grasland op de hoogtekaart/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Doorsnede van A naar B/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Eén greppel van dichtbij/ })).toBeVisible();
  const text = page.locator('app-height-profile');
  await expect(text.getByRole('link', { name: 'Water en poelen' })).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);

  // The link preview is in the HTML itself, for apps that run no scripts.
  const html = await (await page.request.get('/plan/hoogte')).text();
  expect(html).toContain('property="og:title" content="Hoogte en planten · Landje Beesd"');
});

test('gallery opens for visitors', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/fotos');
  await expect(page.getByRole('heading', { level: 1, name: "Foto's" })).toBeVisible();
  // Photos, or the message that there are none yet.
  await expect(page.locator('app-photo-grid img, app-gallery > p').first()).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the logbook opens for visitors, and so does its newest entry', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  await page.locator('mat-toolbar').getByRole('link', { name: 'Logboek' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Logboek' })).toBeVisible();
  // Entries, or the message that there are none yet.
  await expect(page.locator('app-logbook article, app-logbook > p').first()).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // The visits per year are there as soon as there is an entry, and absent without one.
  if (await page.getByRole('heading', { level: 2, name: 'Wanneer ik er was' }).count()) {
    await expect(page.locator('app-visit-years ol svg a circle').first()).toBeVisible();
  }
  // The heatmap of the work is there as soon as there is a track, and absent without one.
  if (await page.getByRole('heading', { level: 2, name: 'Waar ik heb gewerkt' }).count()) {
    await expect(page.locator('app-work-heatmap svg[role="img"]')).toBeVisible();
    await expect(page.getByLabel('Jaar', { exact: true })).toBeVisible();
  }

  const link = page.locator('app-logbook article a').first();
  if (await link.count()) {
    const title = (await link.textContent())!;
    await link.click();
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    await expect(page).toHaveTitle(`${title} · Landje Beesd`);

    // The link preview is in the HTML itself, for apps that run no scripts.
    const html = await (await page.request.get(page.url())).text();
    const preview = await page.evaluate((source) => {
      const served = new DOMParser().parseFromString(source, 'text/html');
      const content = (name: string) => served.querySelector(`meta[property="og:${name}"]`)?.getAttribute('content');
      return { title: content('title'), url: content('url'), image: content('image') };
    }, html);
    // The date comes first, such as "8 mei 2026: ".
    expect(preview.title).toMatch(/^\d{1,2} [a-z]+ \d{4}: /);
    expect(preview.title!.endsWith(`: ${title}`)).toBe(true);
    expect(new URL(preview.url!).pathname).toBe(new URL(page.url()).pathname);
    const image = await page.request.get(new URL(preview.image!).pathname);
    expect(image.headers()['content-type']).toBe('image/jpeg');

    // On to the entry before it, once there are two.
    const earlier = page.getByRole('link', { name: /^Eerder: / });
    if (await earlier.count()) {
      await earlier.click();
      await expect(page.getByRole('link', { name: /^Later: / })).toBeVisible();
    }
  }
});

test('the species page opens for visitors, and links to Waarneming.nl', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  const link = page.locator('mat-toolbar').getByRole('link', { name: 'Wie woont hier' });
  await expect(link).toBeInViewport({ ratio: 1 });
  const text = page.waitForResponse('**/content/bewoners.md');
  await link.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Wie woont hier' })).toBeVisible();
  // The species, as soon as there is a file with them.
  if ((await text).ok()) {
    await expect(page.locator('app-residents .cards h3').first()).toBeVisible();
    await page.locator('app-residents .cards button').first().click();
    const viewer = page.getByRole('dialog', { name: 'Foto bekijken' });
    await expect(viewer.locator('img')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
  }
  await expect(page.getByRole('alert')).toHaveCount(0);
  // Only the links themselves: whether Waarneming.nl is up says nothing about this site.
  await expect(page.locator('app-residents a[href^="https://waarneming.nl/"]')).toHaveCount(2);
});

test('a group of species has an address and a link preview of its own', { tag: '@smoke' }, async ({ page }) => {
  const text = page.waitForResponse('**/content/bewoners.md');
  await page.goto('/bewoners');
  if ((await text).ok()) {
    await expect(page.locator('app-residents .cards h3').first()).toBeVisible();
  }
  const tile = page.getByRole('navigation', { name: 'Groepen' }).getByRole('link').last();
  // The tiles are there as soon as there are two groups.
  if (await tile.count()) {
    const path = (await tile.getAttribute('href'))!;
    await tile.click();
    await expect(page).toHaveURL(path);

    const response = await page.request.get(path);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain('die ik op het land heb gezien.');
    const image = await page.request.get(`/content/previews/bewoners-${path.split('/').pop()}.jpg`);
    expect(image.headers()['content-type']).toBe('image/jpeg');
  }
  expect((await page.request.get('/bewoners/bestaat-niet')).status()).toBe(404);
});

test('the background page opens from the menu, and links to the other pages', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  const link = page.locator('mat-toolbar').getByRole('link', { name: 'Achtergrond' });
  await expect(link).toBeInViewport({ ratio: 1 });
  await link.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Achtergrond' })).toBeVisible();
  await expect(page.getByText('[BART:')).toHaveCount(0);
  // Only the links themselves: whether other sites are up says nothing about this site.
  await expect(page.locator('app-doc-page a[href^="https://"]').first()).toBeVisible();
  await page.locator('app-doc-page a[href="/plan/bodem"]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bodem' })).toBeVisible();
});

test('status page shows a healthy backend', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/status');
  const health = page.getByTestId('health');
  await expect(health).toContainText('ok');
  await expect(health).not.toContainText('error');
});

test('visitors get no login link, and search engines may index', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Het plan' })).toBeVisible();
  await expect(page.locator('a[href*="login"]')).toHaveCount(0);
});

test('search engines get the official address, and no index where there is no page', { tag: '@smoke' }, async ({ page }) => {
  const canonical = page.locator('link[rel="canonical"]');
  const robots = page.locator('meta[name="robots"]');
  await page.goto('/plan/water?van=app');
  await expect(canonical).toHaveAttribute('href', 'https://landjebeesd.nl/plan/water');
  // It follows the visitor to another page.
  await page.locator('mat-toolbar').getByRole('link', { name: "Foto's" }).click();
  await expect(canonical).toHaveAttribute('href', 'https://landjebeesd.nl/fotos');
  await expect(robots).toHaveCount(0);

  const status = await page.goto('/status');
  expect(status!.status()).toBe(200);
  await expect(robots).toHaveAttribute('content', 'noindex');

  for (const path of ['/bestaat-niet', '/logboek/2000-01-01']) {
    const response = await page.goto(path);
    expect(response!.status()).toBe(404);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(robots).toHaveAttribute('content', 'noindex');
    await expect(canonical).toHaveCount(0);
  }
});

test('robots.txt and the sitemap are served', { tag: '@smoke' }, async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.headers()['content-type']).toMatch(/^text\/plain/);
  expect(await robots.text()).toContain('Sitemap: https://landjebeesd.nl/sitemap.xml');

  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.headers()['content-type']).toMatch(/^application\/xml/);
  const xml = await sitemap.text();
  for (const path of ['/', '/plan', '/logboek', '/fotos']) {
    expect(xml).toContain(`<loc>https://landjebeesd.nl${path}</loc>`);
  }
});

test('the favicons are served as images', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  const icons = page.locator('link[rel="icon"]');
  await expect(icons).toHaveCount(2);
  for (const icon of await icons.all()) {
    const href = await icon.evaluate((link: HTMLLinkElement) => link.href);
    const response = await page.request.get(href);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toMatch(/^image\//);
  }
});

test('link previews have an image', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  const url = await page.locator('meta[property="og:image"]').getAttribute('content');
  const response = await page.request.get(new URL(url!).pathname);
  expect(response.headers()['content-type']).toBe('image/jpeg');
});

test('a page has a link preview of its own', { tag: '@smoke' }, async ({ page }) => {
  // The HTML as served, for apps that run no scripts.
  const html = await (await page.request.get('/plan/water')).text();
  expect(html).toContain('property="og:title" content="Water en poelen · Landje Beesd"');
  const image = await page.request.get('/content/previews/plan-water.jpg');
  expect(image.headers()['content-type']).toBe('image/jpeg');
});

test('log in and out', { tag: '@smoke' }, async ({ page }) => {
  const { username, password } = smokeUser();
  await page.goto('/login');
  await page.getByLabel('Gebruikersnaam').fill(username);
  await page.getByLabel('Wachtwoord').fill(password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await expect(page.getByTestId('user')).toHaveText(username);

  // The toolbar also fits a phone when logged in.
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(page.getByRole('button', { name: 'Uitloggen' })).toBeInViewport({ ratio: 1 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);

  await page.getByRole('button', { name: 'Uitloggen' }).click();
  await expect(page.getByTestId('user')).toHaveCount(0);
});

test('fits a 360 px wide phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/', '/plan', '/plan/beheerplan', '/plan/bodem', '/plan/water', '/plan/hoogte', '/achtergrond', '/logboek', '/logboek/2026-10-30', '/fotos', '/bewoners', '/status', '/login']) {
    await page.goto(path);
    await expect(page.locator('main h1, main mat-card').first()).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(360);
  }
});
