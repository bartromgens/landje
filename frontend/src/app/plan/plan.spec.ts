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
    const sections = element.querySelectorAll('section');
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

  it('says so when the text cannot be loaded', async () => {
    http.expectOne('/content/plan.md').flush('', { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });
});
