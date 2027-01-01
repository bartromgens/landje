import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { settle, testPhoto, testProviders } from '../testing';
import { Plan } from './plan';

describe('Plan', () => {
  let fixture: ComponentFixture<Plan>;
  let element: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Plan], providers: testProviders });
    fixture = TestBed.createComponent(Plan);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
  });

  it('shows the sections, with a photo where there is one', async () => {
    http
      .expectOne('/content/plan.md')
      .flush('# Het plan\n\n## Poelen\n\n![x](a)\n\nTekst.\n\n## Hopen\n\n![x](gone)\n\nMeer.');
    http
      .expectOne('/content/photos.json')
      .flush({ photos: [testPhoto('a')], home: { overview: null, highlights: [] } });
    await settle(fixture);
    expect(element.querySelector('h1')?.textContent).toBe('Het plan');
    // Only the sections of plan.md, not those of the components between them.
    const sections = element.querySelectorAll(':scope > section');
    expect(Array.from(sections, (s) => s.textContent.trim())).toEqual([
      'PoelenTekst.',
      'HopenMeer.',
    ]);
    expect(sections[0].querySelector('img')?.getAttribute('alt')).toBe('Bijschrift a');
    expect(sections[1].querySelector('img')).toBeNull();
    const link = element.querySelector('a[href="/plan/beheerplan"]');
    expect(link?.textContent).toBe('Lees het hele beheerplan');
    expect(element.querySelectorAll('a[href="/plan/beheerplan"]').length).toBe(1);
    expect(link?.closest('p')?.previousElementSibling).toBe(element.querySelector('h1'));
  });

  /** The headings in the order of the page, once the land from above has loaded. */
  async function headings(markdown: string): Promise<string[]> {
    http.expectOne('/content/plan.md').flush(markdown);
    http.expectOne('/content/photos.json').flush({ photos: [], home: {} });
    await settle(fixture);
    http
      .expectOne('/content/boven/boven.json')
      .flush({ width: 800, height: 1000, legend: [], treeColour: '#225930' });
    await settle(fixture);
    return Array.from(element.querySelectorAll('h2'), (heading) => heading.textContent);
  }

  it('shows the land from above after the goal', async () => {
    expect(await headings('# Het plan\n\n## Doel\n\n## Maaien\n\n## Poelen')).toEqual([
      'Doel',
      'Het land van boven',
      'Een paar decimeter maakt het verschil',
      'Maaien',
      'Poelen',
    ]);
  });

  it('shows the land from above after the only section', async () => {
    expect(await headings('# Het plan\n\n## Doel')).toEqual([
      'Doel',
      'Het land van boven',
      'Een paar decimeter maakt het verschil',
    ]);
  });

  it('shows the land from above when there are no sections', async () => {
    expect(await headings('# Het plan')).toEqual([
      'Het land van boven',
      'Een paar decimeter maakt het verschil',
    ]);
  });

  // Two greppels, at 20 and 40 metres.
  const line = {
    from: [139623.2, 436784.8],
    to: [139709.7, 436817.5],
    step: 0.5,
    heights: Array.from({ length: 121 }, (_, i) =>
      Math.min(0.5, 0.2 + Math.min(Math.abs(i - 40), Math.abs(i - 80)) / 20),
    ),
  };

  it('shows one drawing of the height, and a link to the rest', async () => {
    http.expectOne('/content/boven/profiel.json').flush(line);
    await headings('# Het plan\n\n## Doel\n\n## Maaien');
    const section = element.querySelector('section.height')!;
    expect(section.querySelectorAll('svg').length).toBe(1);
    expect(section.querySelectorAll('.plant').length).toBe(8);
    expect(section.querySelector('h3')).toBeNull();
    expect(section.querySelector('figcaption')?.textContent).toBe('Hoogte sterk uitvergroot');
    const link = section.querySelector('a[href="/plan/hoogte"]');
    expect(link?.textContent).toBe('Bekijk het hoogteprofiel');
  });

  it('shows the text on the height without a drawing when there is no profile', async () => {
    http.expectOne('/content/boven/profiel.json').flush('', { status: 404, statusText: 'No' });
    await headings('# Het plan\n\n## Doel');
    const section = element.querySelector('section.height')!;
    expect(section.querySelector('figure, svg')).toBeNull();
    expect(section.querySelector('a[href="/plan/hoogte"]')).not.toBeNull();
  });

  it('says so when the text cannot be loaded', async () => {
    http.expectOne('/content/plan.md').flush('', { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });
});
