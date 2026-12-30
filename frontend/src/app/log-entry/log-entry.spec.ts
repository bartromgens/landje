import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { testPhoto } from '../testing';

const entry = {
  slug: '2026-10-30',
  date: '2026-10-30',
  title: 'Gras geharkt',
  paragraphs: ['Eén.', '<b>Twee</b>.'],
  photos: ['b', 'gone', 'a'],
};

describe('LogEntry', () => {
  /** Opens a page through the real routes. The page title waits for the logbook. */
  async function open(path: string, content: object | null): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(path);
    const request = await vi.waitFor(() => http.expectOne('/content/logboek.json'));
    request.flush(content, content ? {} : { status: 500, statusText: 'Error' });
    await navigation;
    http.expectOne('/content/photos.json').flush({
      photos: [testPhoto('a'), testPhoto('b')],
      home: { overview: null, highlights: [] },
    });
    await harness.fixture.whenStable();
    return harness.routeNativeElement!;
  }

  it('shows the date, the text and the photos in order', async () => {
    const element = await open('/logboek/2026-10-30', { entries: [entry] });
    expect(element.querySelector('h1')?.textContent).toBe('Gras geharkt');
    expect(TestBed.inject(Title).getTitle()).toBe('Gras geharkt · Landje Beesd');
    expect(element.querySelector('time')?.textContent).toBe('30 oktober 2026');
    const text = Array.from(element.querySelectorAll('article p'), (p) => p.textContent);
    expect(text).toEqual(['Eén.', '<b>Twee</b>.']);
    const alts = Array.from(element.querySelectorAll('img'), (img) => img.getAttribute('alt'));
    expect(alts).toEqual(['Bijschrift b', 'Bijschrift a']);
    expect(element.querySelector('a[href="/logboek"]')).not.toBeNull();
  });

  it('says so when the entry does not exist', async () => {
    const element = await open('/logboek/2020-01-01', { entries: [entry] });
    expect(element.textContent).toContain('Dit staat niet in het logboek.');
    expect(TestBed.inject(Title).getTitle()).toBe('Logboek · Landje Beesd');
  });

  it('says so when the logbook cannot be loaded', async () => {
    const element = await open('/logboek/2026-10-30', null);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });
});
