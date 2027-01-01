import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import beheerplan from '../../../../../docs/beheerplan.md' with { loader: 'text' };
import { parseDoc } from '../../doc-page/doc';
import { settle, testProviders } from '../../testing';
import { HeightProfile } from './height-profile';
import { groundParts, heightAt, ProfileData, readProfile } from './profile';

const GREPPELS = [18, 32, 46, 60, 74];

/** A line of 92 m: a ditch at both ends with empty cells, ridges at 0.5 and five greppels. */
function line(): ProfileData {
  const heights = Array.from({ length: 185 }, (_, i): number | null => {
    const distance = i / 2;
    const nearest = Math.min(...GREPPELS.map((at) => Math.abs(distance - at)));
    return 0.5 - Math.max(0, 1 - nearest / 4) * 0.3;
  });
  heights.splice(2, 5, -0.1, -0.2, null, -0.3, 0.1);
  heights.splice(178, 5, 0.1, -0.2, null, null, -0.2);
  return { from: [139623.2, 436784.8], to: [139709.7, 436817.5], step: 0.5, heights };
}

describe('reading the profile', () => {
  it('finds the ditches at both ends, flat at the measured level', () => {
    const { ditches, length } = readProfile(line());
    expect(length).toBe(92);
    expect(ditches).toEqual([
      { from: 1, to: 2.5, level: -0.2 },
      { from: 89.5, to: 91, level: -0.2 },
    ]);
  });

  it('finds the five greppels and the ridges around them', () => {
    const { greppels, ridges } = readProfile(line());
    expect(greppels.map((g) => g.distance)).toEqual(GREPPELS);
    for (const greppel of greppels) {
      expect(greppel.height).toBeCloseTo(0.2);
    }
    expect(ridges.map((r) => r.height)).toEqual([0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
  });

  it('bridges empty cells on land, and does not take them for water', () => {
    const data = line();
    data.heights[20] = null;
    data.heights[21] = null;
    expect(heightAt(data, 10.25)).toBeCloseTo(0.5);
    const profile = readProfile(data);
    expect(profile.ditches.length).toBe(2);
    expect(profile.greppels.length).toBe(5);
  });

  it('gives a ditch of only empty cells the level of its lowest bank', () => {
    const data = line();
    data.heights.splice(2, 5, null, null, null, null, null);
    data.heights[1] = 0.3;
    expect(readProfile(data).ditches[0].level).toBe(0.3);
  });

  it('cuts the ground at the water', () => {
    const data = line();
    const parts = groundParts(data, readProfile(data).ditches, 0, 92);
    expect(parts.length).toBe(3);
    expect(parts[1][0]).toEqual({ distance: 2.5, height: -0.2 });
    expect(parts[1].at(-1)).toEqual({ distance: 89.5, height: -0.2 });
  });
});

describe('HeightProfile', () => {
  let fixture: ComponentFixture<HeightProfile>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const text = (selector: string) =>
    Array.from(element.querySelectorAll(selector), (node) => node.textContent.trim());

  async function load(data: ProfileData | null): Promise<void> {
    const request = http.expectOne('/content/boven/profiel.json');
    if (data) {
      request.flush(data);
    } else {
      request.flush('', { status: 404, statusText: 'Not Found' });
    }
    http.expectOne('/content/boven/boven.json').flush({
      width: 792,
      height: 1076,
      bounds: [139589, 436611.5, 139787, 436880.5],
      legend: [],
      treeColour: '#225930',
    });
    await settle(fixture);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HeightProfile], providers: testProviders });
    fixture = TestBed.createComponent(HeightProfile);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
  });

  it('shows the text without a drawing when there is no profile', async () => {
    await load(null);
    expect(element.querySelector('h2')?.textContent).toBe('Een paar decimeter maakt het verschil');
    expect(element.querySelectorAll('p').length).toBe(4);
    expect(element.querySelector('a[href="/plan/water"]')?.textContent).toBe('Water en poelen');
    expect(element.querySelector('figure, svg')).toBeNull();
  });

  it('draws the map with A and B', async () => {
    await load(line());
    const map = element.querySelector('.map')!;
    expect(map.querySelector('image')?.getAttribute('href')).toBe('/content/boven/hoogte.webp');
    expect(text('.map text')).toEqual(['A', 'B']);
    expect(map.getAttribute('aria-label')).toContain('lijn van A naar B');
  });

  it('has the title of the page, and all three drawings', async () => {
    await load(line());
    expect(element.querySelector('h1')?.textContent).toBe('Hoogte en planten');
    expect(element.querySelectorAll('svg').length).toBe(3);
  });

  it('labels both ditches and five greppels, one of them with a pond', async () => {
    await load(line());
    expect(text('.whole .greppel')).toEqual([
      'greppel',
      'greppel',
      'greppel met poel',
      'greppel',
      'greppel',
    ]);
    expect(text('.whole text').filter((label) => label === 'sloot').length).toBe(2);
    expect(element.querySelectorAll('.whole .water').length).toBe(3);
    expect(element.querySelector('.whole')?.getAttribute('aria-label')).toBe(
      'Doorsnede van A naar B, in volgorde: sloot, rug, greppel, rug, greppel, rug, greppel met poel, rug, greppel, rug, greppel, rug, sloot.',
    );
  });

  it('shows the eight plants, the mown ones on the side of A', async () => {
    await load(line());
    expect(text('.plant text')).toEqual([
      'knoopkruid',
      'margriet',
      'kale jonker',
      'pinksterbloem',
      'grote kattenstaart',
      'moerasspirea',
      'grote wederik',
      'echte valeriaan',
    ]);
    const feet = Array.from(element.querySelectorAll('.plant line'), (stem) =>
      Number(stem.getAttribute('y1')),
    );
    // Lower on the screen is a larger y: down to the greppel on one side, up on the other.
    expect(feet.slice(0, 4)).toEqual([...feet.slice(0, 4)].sort((a, b) => a - b));
    expect(feet.slice(4)).toEqual([...feet.slice(4)].sort((a, b) => b - a));
    expect(element.querySelector('.detail')?.getAttribute('aria-label')).toContain(
      'van hoog naar laag: echte valeriaan, grote wederik, moerasspirea, grote kattenstaart',
    );
  });

  it('links only to pages and headings that exist', async () => {
    await load(line());
    const links = Array.from(element.querySelectorAll('a[href^="/"]'), (a) =>
      a.getAttribute('href'),
    );
    expect(links).toEqual([
      '/plan/beheerplan#63-kweekbed',
      '/plan/water',
      '/plan/beheerplan#3-doelsoorten-per-zone',
    ]);
    const headings = parseDoc(beheerplan).blocks.map((block) =>
      block.kind === 'heading' ? `/plan/beheerplan#${block.id}` : '',
    );
    const toHeadings = links.filter((link) => link?.includes('#'));
    expect(headings).toEqual(expect.arrayContaining(toHeadings));
  });

  it('has the caption with a link to AHN', async () => {
    await load(line());
    const caption = element.querySelector('figcaption')!;
    expect(caption.textContent.trim().replace(/\s+/g, ' ')).toBe(
      'De hoogte is sterk uitvergroot. Hoogte: AHN. De poel is een schets, en de planten staan waar ze het best passen, niet precies waar ze nu groeien.',
    );
    expect(caption.querySelector('a')?.getAttribute('href')).toBe('https://www.ahn.nl');
  });
});
