import { BreakpointObserver } from '@angular/cdk/layout';
import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { Entry } from '../logbook-entries';
import { PhotoViewer } from '../photo-viewer/photo-viewer';
import { Photo } from '../photos';
import { settle, testPhoto, testProviders } from '../testing';
import { Home } from './home';

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let element: HTMLElement;

  function create(wide = false) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        ...testProviders,
        {
          provide: BreakpointObserver,
          useValue: { observe: () => of({ matches: wide, breakpoints: {} }) },
        },
      ],
    });
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => create());

  function request() {
    return TestBed.inject(HttpTestingController).expectOne('/content/photos.json');
  }

  function logbook(entries: Partial<Entry>[]) {
    TestBed.inject(HttpTestingController).expectOne('/content/logboek.json').flush({ entries });
  }

  /** `count` highlights h0, h1, ... plus the other photos. */
  function content(count: number, extra: Photo[] = []) {
    const highlights = Array.from({ length: count }, (_, i) => testPhoto(`h${i}`, '2026-05-01'));
    request().flush({
      photos: [...highlights, ...extra],
      home: { overview: null, highlights: highlights.map((photo) => photo.id), species: 87 },
    });
  }

  function residentsContent(species: number | null, residents?: string[]) {
    request().flush({
      photos: [testPhoto('a'), testPhoto('b', null, false), testPhoto('c'), testPhoto('d')],
      home: { overview: null, highlights: [], residents, species },
    });
  }

  function residentsBlock() {
    return element.querySelector<HTMLAnchorElement>('[data-testid="residents"]');
  }

  function text(block: Element | null) {
    return block?.querySelector('p')?.textContent?.replace(/\s+/g, ' ').trim();
  }

  /** What is in the highlights area, in page order. */
  function layout(): string[] {
    return Array.from(element.querySelectorAll('[data-testid="highlights"] > *'), (child) =>
      child.matches('app-photo-grid')
        ? `grid:${child.querySelectorAll('li').length}`
        : (child.getAttribute('data-testid') ?? child.className),
    );
  }

  const entry = { slug: 'x', date: '2026-05-01', title: 'Maaien', photos: [] };

  it('shows the title and text without any photos', async () => {
    request().flush({ photos: [], home: { overview: null, highlights: [] } });
    await settle(fixture);
    expect(element.querySelector('h1')?.textContent).toBe('Landje Beesd');
    expect(element.textContent).toContain('Ik graaf poelen voor kikkers en libellen.');
    expect(element.querySelector('img, ul, [role="alert"]')).toBeNull();
  });

  it('says that part of the land is ruigte that is not mowed', async () => {
    request().flush({ photos: [], home: { overview: null, highlights: [] } });
    await settle(fixture);
    const text = (element.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain(
      'Een stuk bloemrijk grasland, ruigte en een populierenbos in de Polder over den Graaf, waar de natuur de ruimte krijgt.',
    );
    expect(text).toContain(
      'De hogere delen maai ik met de zeis, steeds een stukje, zodat er altijd iets blijft bloeien en dieren kunnen schuilen. De natte delen laat ik ruig.',
    );
    expect(text).not.toContain('Het grasland maai ik');
  });

  it('says so when the photos cannot be loaded', async () => {
    request().flush(null, { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('shows the overview and highlights, and opens a highlight full screen', async () => {
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(null!);
    const a = { ...testPhoto('a'), alt: 'Paarse bloemen' };
    request().flush({
      photos: [a, testPhoto('b'), testPhoto('c')],
      home: { overview: 'b', highlights: ['c', 'a'] },
    });
    await settle(fixture);
    expect(element.querySelector('[data-testid="overview"]')?.getAttribute('alt')).toBe(
      'Bijschrift b',
    );
    const images = Array.from(element.querySelectorAll('li img'));
    expect(images.map((image) => image.getAttribute('alt'))).toEqual([
      'Bijschrift c',
      'Paarse bloemen',
    ]);

    element.querySelectorAll<HTMLButtonElement>('li button')[1].click();
    expect(open).toHaveBeenCalledWith(
      PhotoViewer,
      expect.objectContaining({
        data: { photos: [expect.objectContaining({ id: 'c' }), a], index: 1 },
      }),
    );
  });

  it('shows outlined pills to the main pages, in menu order', async () => {
    request().flush({ photos: [], home: { overview: null, highlights: [] } });
    await settle(fixture);
    const pills = Array.from(element.querySelectorAll<HTMLAnchorElement>('.pills a'));
    expect(pills.map((pill) => [pill.textContent, pill.getAttribute('href')])).toEqual([
      ["Foto's", '/fotos'],
      ['Logboek', '/logboek'],
      ['Wie woont hier', '/bewoners'],
      ['Het plan', '/plan'],
    ]);
    // A filled pill means the current page, which home is not among.
    expect(element.querySelector('.pills .filled')).toBeNull();
    // Right below the large photo, before the text.
    expect(element.querySelector('header + nav.pills + section.text')).not.toBeNull();
  });

  it('shows the album block with the newest non-highlight photo of each season', async () => {
    content(1, [
      testPhoto('old-spring', '2025-04-01'),
      testPhoto('new-spring', '2026-04-01'),
      testPhoto('summer', '2025-07-01'),
      testPhoto('winter', '2026-01-15'),
      testPhoto('undated'),
    ]);
    logbook([]);
    await settle(fixture);
    const album = element.querySelector<HTMLAnchorElement>('[data-testid="album"]')!;
    expect(album.getAttribute('href')).toBe('/fotos');
    expect(album.querySelector('h2')?.textContent).toBe("Alle foto's");
    expect(album.textContent).toContain('Bekijk het hele fotoalbum, per jaar en seizoen');
    const files = Array.from(album.querySelectorAll('img'), (img) => img.getAttribute('src'));
    // Spring, summer and winter; autumn has no photo and is left out.
    expect(files).toEqual([
      '/content/photos/new-spring-960.webp',
      '/content/photos/summer-960.webp',
      '/content/photos/winter-960.webp',
    ]);
  });

  it('leaves photos that are not in the album out of the album block', async () => {
    content(1, [
      testPhoto('hidden', '2026-05-01', false),
      testPhoto('shown', '2026-04-01'),
      testPhoto('only-hidden', '2025-07-01', false),
    ]);
    logbook([]);
    await settle(fixture);
    const album = element.querySelector('[data-testid="album"]')!;
    const files = Array.from(album.querySelectorAll('img'), (img) => img.getAttribute('src'));
    expect(files).toEqual(['/content/photos/shown-960.webp']);
  });

  it('shows the album block without a strip when there are no photos', async () => {
    request().flush({ photos: [], home: { overview: null, highlights: [] } });
    logbook([]);
    await settle(fixture);
    const album = element.querySelector('[data-testid="album"]')!;
    expect(album.getAttribute('href')).toBe('/fotos');
    expect(album.querySelector('img')).toBeNull();
  });

  it('puts the blocks after the 6th and 12th photo', async () => {
    content(15);
    logbook([entry]);
    await settle(fixture);
    expect(layout()).toEqual(['grid:6', 'album', 'grid:6', 'latest', 'grid:3', 'residents']);
  });

  it('puts the first block after the 8th photo on a wide screen', async () => {
    create(true);
    content(15);
    logbook([entry]);
    await settle(fixture);
    expect(layout()).toEqual(['grid:8', 'album', 'grid:4', 'latest', 'grid:3', 'residents']);
  });

  it('puts the blocks after the last photo when there are fewer than 18', async () => {
    content(4);
    logbook([entry]);
    await settle(fixture);
    expect(layout()).toEqual(['grid:4', 'album', 'latest', 'residents']);

    create();
    content(9);
    logbook([entry]);
    await settle(fixture);
    expect(layout()).toEqual(['grid:6', 'album', 'grid:3', 'latest', 'residents']);
  });

  it('shows the newest log entry with its first photo, and a link to the logbook', async () => {
    content(1, [testPhoto('foto', '2026-05-02')]);
    logbook([
      {
        ...entry,
        slug: '2026-07-11',
        date: '2026-07-11',
        title: 'Poel gegraven',
        photos: ['foto'],
      },
      { ...entry, slug: '2026-05-22', date: '2026-05-22', title: 'Gemaaid', photos: ['h0'] },
    ]);
    await settle(fixture);
    const latest = element.querySelector('[data-testid="latest"]')!;
    expect(latest.querySelector('h2')?.textContent).toBe('Laatst op het land');
    expect(latest.querySelector('time')?.textContent).toBe('11 juli 2026');
    const title = latest.querySelector('a.title')!;
    expect(title.textContent).toBe('Poel gegraven');
    expect(title.getAttribute('href')).toBe('/logboek/2026-07-11');
    expect(latest.querySelector('img')?.getAttribute('alt')).toBe('Bijschrift foto');
    expect(latest.querySelector('a.more')?.getAttribute('href')).toBe('/logboek');
    expect(latest.querySelector('a.more')?.textContent).toContain('Naar het logboek');
  });

  it('shows only the date and title when the newest entry has no photo', async () => {
    content(1);
    logbook([{ ...entry, date: '2026-07-11', title: 'Poel gegraven' }]);
    await settle(fixture);
    const latest = element.querySelector('[data-testid="latest"]')!;
    expect(latest.querySelector('img')).toBeNull();
    expect(latest.textContent).toContain('11 juli 2026');
    expect(latest.textContent).toContain('Poel gegraven');
  });

  it('leaves out the latest block without log entries, or when they cannot load', async () => {
    content(1);
    logbook([]);
    await settle(fixture);
    expect(element.querySelector('[data-testid="latest"]')).toBeNull();
    expect(element.textContent).not.toContain('Laatst op het land');

    create();
    content(1);
    TestBed.inject(HttpTestingController)
      .expectOne('/content/logboek.json')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(element.querySelector('[data-testid="latest"]')).toBeNull();
  });

  it('ends with the block "Wie woont hier", without a button to all photos', async () => {
    residentsContent(87, ['d', 'b', 'a', 'c']);
    logbook([]);
    await settle(fixture);
    const block = residentsBlock()!;
    expect(block.getAttribute('href')).toBe('/bewoners');
    expect(block.querySelector('h2')?.textContent).toBe('Wie woont hier');
    expect(text(block)).toBe('87 soorten die ik op het land heb gezien');
    expect(block.querySelector('mat-icon')).not.toBeNull();
    const images = Array.from(block.querySelectorAll('img'));
    // In the order of the list, also a photo that is not in the album.
    expect(images.map((image) => image.getAttribute('src'))).toEqual(
      ['d', 'b', 'a', 'c'].map((id) => `/content/photos/${id}-960.webp`),
    );
    expect(images.every((image) => image.getAttribute('loading') === 'lazy')).toBe(true);
    expect(element.querySelector('[data-testid="highlights"] > :last-child')).toBe(block);
    expect(element.querySelector('.all')).toBeNull();
    // Only the album block still leads to all photos.
    expect(element.querySelectorAll('[data-testid="highlights"] a[href="/fotos"]')).toHaveLength(1);
  });

  it('writes one species as such', async () => {
    residentsContent(1);
    await settle(fixture);
    expect(text(residentsBlock())).toBe('1 soort die ik op het land heb gezien');
  });

  it('shows the block "Wie woont hier" without photos when there is no list', async () => {
    residentsContent(87);
    await settle(fixture);
    expect(text(residentsBlock())).toBe('87 soorten die ik op het land heb gezien');
    expect(residentsBlock()!.querySelector('img, .strip')).toBeNull();
  });

  it('leaves out the block "Wie woont hier" without bewoners.md', async () => {
    residentsContent(null, ['a']);
    await settle(fixture);
    expect(residentsBlock()).toBeNull();
    expect(element.textContent).not.toContain('op het land heb gezien');
  });

  it('keeps the space of the number and the photos until they arrive', async () => {
    const block = residentsBlock()!;
    expect(text(block)).toBe('00 soorten die ik op het land heb gezien');
    expect(block.querySelector('.pending')?.textContent).toBe('00');
    expect(block.querySelectorAll('.strip .frame')).toHaveLength(4);
    residentsContent(87, ['a']);
    await settle(fixture);
    expect(residentsBlock()!.querySelector('.pending')).toBeNull();
  });

  it('links to "Wie woont hier" without a number when the photos cannot be loaded', async () => {
    request().flush(null, { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(residentsBlock()?.getAttribute('href')).toBe('/bewoners');
    expect(residentsBlock()?.querySelector('p')).toBeNull();
  });

  it('swipes through all highlights, also when opened from another group', async () => {
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(null!);
    content(8);
    logbook([]);
    await settle(fixture);
    element.querySelectorAll<HTMLButtonElement>('li button')[7].click();
    const data = open.mock.calls[0][1]!.data as { photos: Photo[]; index: number };
    expect(data.photos.map((photo) => photo.id)).toEqual(
      Array.from({ length: 8 }, (_, i) => `h${i}`),
    );
    expect(data.index).toBe(7);
  });
});
