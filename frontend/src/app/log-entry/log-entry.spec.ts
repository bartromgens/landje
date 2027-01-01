import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { provideIcons } from '../icons';
import { PhotoViewer, ViewerData } from '../photo-viewer/photo-viewer';
import { testPhoto } from '../testing';

const entry = {
  slug: '2026-10-30',
  date: '2026-10-30',
  title: 'Gras geharkt',
  paragraphs: ['Eén.', '<b>Twee</b>.'],
  photos: ['b', 'gone', 'a'],
  map: null as object | null,
};

describe('LogEntry', () => {
  /** Opens a page through the real routes. The page title waits for the logbook. */
  async function open(
    path: string,
    content: object | null,
    photos = [testPhoto('a'), testPhoto('b')],
  ): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
        provideIcons(),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(path);
    const request = await vi.waitFor(() => http.expectOne('/content/logboek.json'));
    request.flush(content, content ? {} : { status: 500, statusText: 'Error' });
    await navigation;
    http.expectOne('/content/photos.json').flush({
      photos,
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

  it('shows whole photos, and opens the one that is tapped', async () => {
    const element = await open('/logboek/2026-10-30', { entries: [entry] });
    const dialog = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(null!);
    expect(element.querySelector('app-photo-grid')!.classList).toContain('whole');

    element.querySelectorAll<HTMLButtonElement>('app-photo-grid button')[1].click();
    const { photos, index } = dialog.mock.calls[0][1]?.data as ViewerData;
    expect(dialog.mock.calls[0][0]).toBe(PhotoViewer);
    expect(photos.map((photo) => photo.id)).toEqual(['b', 'a']);
    expect(index).toBe(1);
  });

  it('shows a photo that is not in the album', async () => {
    const element = await open('/logboek/2026-10-30', { entries: [entry] }, [
      testPhoto('a'),
      testPhoto('b', null, false),
    ]);
    const alts = Array.from(element.querySelectorAll('img'), (img) => img.getAttribute('alt'));
    expect(alts).toEqual(['Bijschrift b', 'Bijschrift a']);
  });

  it('shows a map only when the entry has one', async () => {
    const map = { width: 4, height: 4, outlines: [], cell: 4, cells: [[0, 0, 5]] };
    const other = { ...entry, slug: '2026-05-01', map };
    const element = await open('/logboek/2026-10-30', { entries: [entry, other] });
    expect(element.querySelector('app-work-map')).toBeNull();
    TestBed.resetTestingModule();
    const mapped = await open('/logboek/2026-05-01', { entries: [entry, other] });
    expect(mapped.querySelectorAll('app-work-map rect')).toHaveLength(1);
  });

  // Newest first, with two entries on one day.
  const logbook = [
    { ...entry, slug: '2026-10-30', title: 'Gras geharkt' },
    { ...entry, slug: '2026-05-08-avond', date: '2026-05-08', title: 'Avond' },
    { ...entry, slug: '2026-05-08', date: '2026-05-08', title: 'De tweede poel gegraven' },
  ];

  /** The label and address of each arrow, and of each block. */
  function links(element: HTMLElement) {
    return {
      arrows: Array.from(element.querySelectorAll('.arrows a'), (a) => [
        a.getAttribute('aria-label'),
        a.getAttribute('href'),
      ]),
      blocks: Array.from(element.querySelectorAll('.neighbours a'), (a) => [
        a.className,
        a.getAttribute('href'),
        a.querySelector('time')?.textContent,
        a.querySelector('.title')?.textContent,
      ]),
    };
  }

  it('links to the earlier and the later entry, in the order of the logbook', async () => {
    const element = await open('/logboek/2026-05-08-avond', { entries: logbook });
    expect(links(element)).toEqual({
      arrows: [
        ['Eerder: 8 mei 2026, De tweede poel gegraven', '/logboek/2026-05-08'],
        ['Later: 30 oktober 2026, Gras geharkt', '/logboek/2026-10-30'],
      ],
      blocks: [
        ['earlier', '/logboek/2026-05-08', '8 mei 2026', 'De tweede poel gegraven'],
        ['later', '/logboek/2026-10-30', '30 oktober 2026', 'Gras geharkt'],
      ],
    });
  });

  it('has only a later entry at the oldest one, in its own place', async () => {
    const element = await open('/logboek/2026-05-08', { entries: logbook });
    const { arrows, blocks } = links(element);
    expect(arrows.map(([, href]) => href)).toEqual(['/logboek/2026-05-08-avond']);
    expect(blocks.map(([side]) => side)).toEqual(['later']);
    expect(element.querySelector('.arrows')!.firstElementChild!.tagName).toBe('SPAN');
  });

  it('has only an earlier entry at the newest one, in its own place', async () => {
    const element = await open('/logboek/2026-10-30', { entries: logbook });
    const { arrows, blocks } = links(element);
    expect(arrows.map(([, href]) => href)).toEqual(['/logboek/2026-05-08-avond']);
    expect(blocks.map(([side]) => side)).toEqual(['earlier']);
    expect(element.querySelector('.arrows')!.lastElementChild!.tagName).toBe('SPAN');
  });

  it('has no arrows or blocks with a single entry', async () => {
    const element = await open('/logboek/2026-10-30', { entries: [entry] });
    expect(links(element)).toEqual({ arrows: [], blocks: [] });
    expect(element.querySelector('.neighbours')).toBeNull();
  });

  it('goes to another entry and changes the page title', async () => {
    const element = await open('/logboek/2026-10-30', { entries: logbook });
    element.querySelector<HTMLAnchorElement>('.arrows a')!.click();
    await vi.waitFor(() => expect(element.querySelector('h1')?.textContent).toBe('Avond'));
    expect(TestBed.inject(Title).getTitle()).toBe('Avond · Landje Beesd');
  });

  it('says so when the entry does not exist', async () => {
    const element = await open('/logboek/2020-01-01', { entries: [entry] });
    expect(element.querySelector('a.pill[href="/logboek"]')).not.toBeNull();
    expect(links(element)).toEqual({ arrows: [], blocks: [] });
    expect(element.textContent).toContain('Dit staat niet in het logboek.');
    expect(TestBed.inject(Title).getTitle()).toBe('Logboek · Landje Beesd');
  });

  it('keeps an unknown entry out of search engines, and no other', async () => {
    const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute('content');
    // Earlier tests share the document.
    document.querySelector('meta[name="robots"]')?.remove();
    await open('/logboek/2026-10-30', { entries: [entry] });
    expect(robots()).toBeUndefined();
    TestBed.resetTestingModule();
    await open('/logboek/2020-01-01', { entries: [entry] });
    expect(robots()).toBe('noindex');
    document.querySelector('meta[name="robots"]')!.remove();
  });

  it('says so when the logbook cannot be loaded', async () => {
    const element = await open('/logboek/2026-10-30', null);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(element.querySelector('a.pill[href="/logboek"]')).not.toBeNull();
    expect(element.querySelector('.arrows')).toBeNull();
  });
});
