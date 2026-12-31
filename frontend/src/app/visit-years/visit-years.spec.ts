import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Entry } from '../logbook-entries';
import { testProviders } from '../testing';
import { dotRadius, lengthText, VisitYears } from './visit-years';

function entry(date: string, title: string, minutes: number | null): Entry {
  return { slug: date, date, title, paragraphs: [], photos: [], map: null, minutes };
}

describe('VisitYears', () => {
  let fixture: ComponentFixture<VisitYears>;
  let element: HTMLElement;

  function show(entries: Entry[]): void {
    fixture.componentRef.setInput('entries', entries);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [VisitYears], providers: testProviders });
    fixture = TestBed.createComponent(VisitYears);
    element = fixture.nativeElement as HTMLElement;
  });

  it('shows nothing without log entries', () => {
    show([]);
    expect(element.textContent?.trim()).toBe('');
  });

  it('has a row for each year, newest first, with the number of visits', () => {
    show([
      entry('2026-10-30', 'C', 60),
      entry('2026-05-08', 'B', 120),
      entry('2025-09-01', 'A', null),
    ]);
    expect(element.querySelector('h2')?.textContent).toBe('Wanneer ik er was');
    const rows = Array.from(element.querySelectorAll('li'));
    expect(rows.map((row) => row.querySelector('.year')?.textContent)).toEqual(['2026', '2025']);
    expect(rows.map((row) => row.querySelector('.count')?.textContent)).toEqual([
      '2 keer',
      '1 keer',
    ]);
    expect(rows[0].querySelectorAll('a')).toHaveLength(2);
  });

  it('makes each dot a link to its entry, named by date, title and length', () => {
    show([entry('2026-05-08', 'De tweede poel gegraven', 300)]);
    const link = element.querySelector('li a')!;
    expect(link.getAttribute('href')).toBe('/logboek/2026-05-08');
    expect(link.getAttribute('aria-label')).toBe('8 mei 2026, De tweede poel gegraven, 5 uur');
  });

  it('draws the area of a dot in proportion to the length of the visit', () => {
    show([entry('2026-05-01', 'Kort', 60), entry('2026-05-02', 'Lang', 240)]);
    const [long, short] = Array.from(element.querySelectorAll('li circle')).map((circle) =>
      Number(circle.getAttribute('r')),
    );
    expect(long / short).toBeCloseTo(2);
    expect(short).toBeCloseTo(dotRadius(60));
  });

  it('draws a small open dot for an entry without a track', () => {
    show([entry('2026-05-08', 'Zonder spoor', null)]);
    const circle = element.querySelector('li circle')!;
    expect(circle.classList).toContain('open');
    expect(Number(circle.getAttribute('r'))).toBeLessThan(dotRadius(60));
    expect(element.querySelector('li a')?.getAttribute('aria-label')).toBe(
      '8 mei 2026, Zonder spoor',
    );
  });

  it('puts the dots on one axis from January to December', () => {
    show([
      entry('2026-01-01', 'A', 60),
      entry('2025-12-31', 'B', 60),
      entry('2026-07-01', 'C', 60),
    ]);
    const x = Array.from(element.querySelectorAll('li circle')).map((circle) =>
      parseFloat(circle.getAttribute('cx')!),
    );
    expect(x[0]).toBeLessThan(5);
    expect(x[1]).toBeCloseTo(50, 0);
    expect(x[2]).toBeGreaterThan(95);
    expect(element.querySelectorAll('.axis .long')).toHaveLength(12);
  });

  it('shows the text of the dot that has the focus', () => {
    show([entry('2026-05-08', 'De tweede poel gegraven', 300)]);
    const link = element.querySelector('li a')!;
    link.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(element.querySelector('.tip')?.textContent).toBe(
      '8 mei 2026, De tweede poel gegraven, 5 uur',
    );
    link.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(element.querySelector('.tip')?.textContent).toBe('');
  });

  it('has a legend with a dot of 1 and one of 4 hours', () => {
    show([entry('2026-05-08', 'A', 60)]);
    expect(element.querySelector('.legend')?.textContent).toContain('1 uur');
    expect(element.querySelector('.legend')?.textContent).toContain('4 uur');
  });

  it('writes a length in hours and minutes', () => {
    expect(lengthText(45)).toBe('45 min');
    expect(lengthText(300)).toBe('5 uur');
    expect(lengthText(80)).toBe('1 uur 20 min');
  });
});
