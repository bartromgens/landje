import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { settle, testPhoto, testProviders } from '../testing';
import { Residents } from './residents';

const species = (name: string, photo: string) =>
  `### ${name}\n\n*Latijn ${name}*\n\n![Beeld ${name}](${photo})\n\nTekst ${name}.\n\n`;

describe('Residents', () => {
  let fixture: ComponentFixture<Residents>;
  let element: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Residents], providers: testProviders });
    fixture = TestBed.createComponent(Residents);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => TestBed.inject(MatDialog).closeAll());

  async function load(markdown: string): Promise<void> {
    http.expectOne('/content/bewoners.md').flush(markdown);
    http
      .expectOne('/content/photos.json')
      .flush({ photos: [testPhoto('a'), testPhoto('b')], home: {} });
    await settle(fixture);
  }

  const texts = (selector: string) =>
    Array.from(element.querySelectorAll(selector), (found) => found.textContent.trim());

  const links = () =>
    Array.from(element.querySelectorAll('.links a'), (link) => [
      link.textContent.trim(),
      link.getAttribute('href'),
    ]);

  const waarneming = [
    ['Alle soorten op Waarneming.nl', 'https://waarneming.nl/locations/users/71699/species/'],
    [
      "Foto's op Waarneming.nl",
      'https://waarneming.nl/locations/users/71699/photos/?date_after=2000-01-01',
    ],
  ];

  it('shows a card per species, without a row of pills for one group', async () => {
    await load(`# Titel\n\nInleiding.\n\n## Vlinders\n\n${species('Een', 'a')}`);
    expect(element.querySelector('h1')?.textContent).toBe('Titel');
    expect(texts(':scope > p')).toEqual([
      'Inleiding.',
      'Alle soorten die ik heb gevonden staan op Waarneming.nl.',
    ]);
    expect(texts('h2')).toEqual(['Vlinders']);
    expect(texts('.cards h3, .cards p')).toEqual(['Een', 'Latijn Een', 'Tekst Een.']);
    const card = element.querySelector('.cards li')!;
    expect(card.querySelector('img')?.getAttribute('alt')).toBe('Beeld Een');
    expect(card.querySelector('button')?.style.backgroundColor).not.toBe('');
    expect(element.querySelector('nav')).toBeNull();
    expect(links()).toEqual(waarneming);
  });

  it('leaves out only the photo when it does not exist', async () => {
    await load(`# T\n\n## Vlinders\n\n${species('Weg', 'gone')}`);
    const card = element.querySelector('.cards li')!;
    expect(card.querySelector('.frame, img')).toBeNull();
    expect(card.querySelector('h3')?.textContent).toBe('Weg');
    expect(card.textContent).toContain('Tekst Weg.');
  });

  it('has a tile per group with its first photo and number of species', async () => {
    await load(
      `# T\n\n## Vlinders\n\n${species('Weg', 'gone')}${species('Een', 'a')}` +
        `## Amfibieën\n\n${species('Twee', 'b')}## Libellen en juffers`,
    );
    expect(texts('nav .name')).toEqual(['Vlinders', 'Amfibieën', 'Libellen en juffers']);
    expect(texts('nav .count')).toEqual(['2 soorten', '1 soort', '0 soorten']);
    const tiles = Array.from(element.querySelectorAll('nav a'));
    expect(tiles.map((tile) => tile.getAttribute('href'))).toEqual([
      '/bewoners/vlinders',
      '/bewoners/amfibieen',
      '/bewoners/libellen-en-juffers',
    ]);
    // The first species that has a photo, not the first species.
    expect(tiles.map((tile) => tile.querySelector('img')?.getAttribute('src') ?? null)).toEqual([
      '/content/photos/a-960.webp',
      '/content/photos/b-960.webp',
      null,
    ]);
    expect(tiles[0].querySelector('img')?.getAttribute('alt')).toBe('');
  });

  it('opens a photo full screen, to swipe through all species on the page', async () => {
    await load(
      `# T\n\n## Vlinders\n\n${species('Een', 'a')}${species('Weg', 'gone')}` +
        `## Libellen\n\n${species('Twee', 'b')}`,
    );
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open');
    element.querySelectorAll<HTMLButtonElement>('.cards button')[1].click();
    const data = open.mock.calls[0][1]?.data as { photos: { id: string }[]; index: number };
    expect(data.photos.map((photo) => photo.id)).toEqual(['a', 'b']);
    expect(data.index).toBe(1);
  });

  it('shows the title and the links without the file', async () => {
    http.expectOne('/content/bewoners.md').flush('', { status: 404, statusText: 'No' });
    http.expectOne('/content/photos.json').flush({ photos: [], home: {} });
    await settle(fixture);
    expect(element.querySelector('h1')?.textContent).toBe('Wie woont hier');
    expect(element.querySelector('h2, .cards, [role="alert"]')).toBeNull();
    expect(links()).toEqual(waarneming);
  });
});
