import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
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
