import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { Auth } from './auth';
import { settle, testProviders } from './testing';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [App], providers: testProviders });
  });

  it('shows visitors no login link', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('a[href*="login"]')).toBeNull();
    expect(element.querySelector('[data-testid="user"]')).toBeNull();
  });

  it('links the brand to home, and highlights the current page', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.brand')?.getAttribute('href')).toBe('/');
    expect(element.querySelector('[aria-current]')).toBeNull();

    const router = TestBed.inject(Router);
    router.resetConfig([{ path: '**', children: [] }]);
    await router.navigateByUrl('/plan/water');
    await fixture.whenStable();
    const current = Array.from(element.querySelectorAll('nav [aria-current="page"]'));
    expect(current.map((link) => link.textContent.trim())).toEqual(['Het plan']);
  });

  it('opens a page at the heading in its address, and at the top without one', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    const heading = document.createElement('h2');
    heading.id = 'poelen';
    heading.tabIndex = -1;
    heading.scrollIntoView = vi.fn();
    element.querySelector('main')!.append(heading);
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: '**', children: [] }]);

    await router.navigateByUrl('/plan/water#poelen');
    await settle(fixture);
    expect(heading.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(heading);

    await router.navigateByUrl('/plan/bodem');
    await settle(fixture);
    expect(heading.scrollIntoView).toHaveBeenCalledTimes(1);
    element.remove();
  });

  it('keeps the head of the first page, and sets it for the pages after that', async () => {
    // Earlier tests share the document.
    document.head.querySelectorAll('link[rel="canonical"], meta[name="robots"]').forEach((tag) => {
      tag.remove();
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: '**', children: [] }]);
    const canonical = () => document.querySelector('link[rel="canonical"]')?.getAttribute('href');
    const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute('content');

    // The backend already set the head of the page that the visitor opened.
    await router.navigateByUrl('/onbekend');
    expect(canonical()).toBeUndefined();

    await router.navigateByUrl('/plan/water?a=1#poelen');
    expect(canonical()).toBe('https://landjebeesd.nl/plan/water');
    await router.navigateByUrl('/status');
    expect(robots()).toBe('noindex');
    expect(canonical()).toBeUndefined();
    await router.navigateByUrl('/fotos');
    expect(robots()).toBeUndefined();
    expect(canonical()).toBe('https://landjebeesd.nl/fotos');
    document.querySelector('link[rel="canonical"]')!.remove();
  });

  it('lists the pages in the menu order', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const links = Array.from(element.querySelectorAll('nav a'));
    expect(links.map((link) => link.textContent.trim())).toEqual([
      "Foto's",
      'Logboek',
      'Wie woont hier',
      'Het plan',
      'Achtergrond',
    ]);
  });

  /** Opens the menu on an address, and returns its panel. */
  async function openMenu(url: string): Promise<Element> {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: '**', children: [] }]);
    await router.navigateByUrl(url);
    await settle(fixture);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.menu-button')!.click();
    await settle(fixture);
    return document.querySelector('.mat-mdc-menu-panel')!;
  }

  it('shows the pages below the plan as a group in the menu', async () => {
    const menu = await openMenu('/');
    const names = (selector: string) =>
      Array.from(menu.querySelectorAll(selector), (item) => item.textContent.trim());
    const below = ['Beheerplan', 'Bodem', 'Water en poelen', 'Hoogte en planten'];
    expect(names('a[role="menuitem"]')).toEqual([
      "Foto's",
      'Logboek',
      'Wie woont hier',
      'Het plan',
      ...below,
      'Achtergrond',
    ]);
    expect(names('a.sub')).toEqual(below);
    expect(names('[role="group"] a')).toEqual(below);
    const label = menu.querySelector('[role="group"]')!.getAttribute('aria-labelledby')!;
    expect(document.getElementById(label)?.textContent.trim()).toBe('Het plan');
  });

  it.each([
    ['/plan', 'Het plan'],
    ['/plan/beheerplan#44-poelen', 'Beheerplan'],
    ['/plan/bodem', 'Bodem'],
    ['/plan/water', 'Water en poelen'],
    ['/plan/hoogte', 'Hoogte en planten'],
    ['/logboek/2026-10-30', 'Logboek'],
  ])('marks only one page in the menu on %s', async (url, name) => {
    const menu = await openMenu(url);
    for (const marked of ['[aria-current="page"]', '.active']) {
      const found = Array.from(menu.querySelectorAll(marked), (item) => item.textContent.trim());
      expect(found).toEqual([name]);
    }
  });

  it('shows the username when logged in, and logs out', async () => {
    const auth = TestBed.inject(Auth);
    auth.user.set({ id: 1, username: 'bart' });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-testid="user"]')?.textContent).toBe('bart');

    const buttons = Array.from(element.querySelectorAll('button'));
    buttons.find((b) => b.textContent.includes('Uitloggen'))?.click();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/logout/')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(auth.loggedIn()).toBe(false);
  });
});
