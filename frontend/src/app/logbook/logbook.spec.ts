import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { settle, testPhoto, testProviders } from '../testing';
import { Logbook } from './logbook';

describe('Logbook', () => {
  let fixture: ComponentFixture<Logbook>;
  let element: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Logbook], providers: testProviders });
    fixture = TestBed.createComponent(Logbook);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
  });

  it('lists the entries with their first photo, linked to their page', async () => {
    http.expectOne('/content/logboek.json').flush({
      entries: [
        { slug: '2026-10-30', date: '2026-10-30', title: 'B', paragraphs: [], photos: ['b', 'a'] },
        { slug: '2026-05-01', date: '2026-05-01', title: 'A', paragraphs: [], photos: [] },
      ],
    });
    http.expectOne('/content/photos.json').flush({
      photos: [testPhoto('a'), testPhoto('b')],
      home: { overview: null, highlights: [] },
    });
    await settle(fixture);
    const [first, second] = Array.from(element.querySelectorAll('article'));
    expect(first.querySelector('time')?.textContent).toBe('30 oktober 2026');
    expect(first.querySelector('a')?.getAttribute('href')).toBe('/logboek/2026-10-30');
    expect(first.querySelectorAll('img')).toHaveLength(1);
    expect(first.querySelector('img')?.getAttribute('alt')).toBe('Bijschrift b');
    expect(second.querySelector('time')?.textContent).toBe('1 mei 2026');
    expect(second.querySelector('img')).toBeNull();
  });

  it('says so when there are no entries yet', async () => {
    expect(element.textContent).not.toContain('nog niets');
    http.expectOne('/content/logboek.json').flush({ entries: [] });
    await settle(fixture);
    expect(element.textContent).toContain('Er staat nog niets in het logboek.');
  });

  it('says so when the logbook cannot be loaded', async () => {
    http.expectOne('/content/logboek.json').flush(null, { status: 500, statusText: 'Error' });
    await settle(fixture);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });
});
