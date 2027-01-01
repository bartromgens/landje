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

  it('lists the pages in the menu order', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const links = Array.from(element.querySelectorAll('nav a'));
    expect(links.map((link) => link.textContent.trim())).toEqual([
      "Foto's",
      'Logboek',
      'Het plan',
      'Wie woont hier',
      'Achtergrond',
    ]);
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
