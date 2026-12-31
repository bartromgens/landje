import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { settle, testProviders } from '../testing';
import { WorkHeatmap } from './work-heatmap';

const OUTLINE = {
  width: 40,
  height: 60,
  outlines: [
    [
      [0, 0],
      [40, 0],
      [40, 60],
      [0, 0],
    ],
  ],
  cell: 4,
};

const HEATMAPS = {
  map: OUTLINE,
  years: [
    {
      year: 2026,
      cells: [
        [1, 1, 5],
        [2, 2, 3],
        [3, 3, 1],
      ],
      months: [
        { month: 5, cells: [[1, 1, 2]] },
        { month: 10, cells: [[2, 2, 5]] },
      ],
    },
    { year: 2025, cells: [[4, 4, 4]], months: [{ month: 9, cells: [[4, 4, 4]] }] },
  ],
};

describe('WorkHeatmap', () => {
  let fixture: ComponentFixture<WorkHeatmap>;
  let element: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [WorkHeatmap], providers: testProviders });
    fixture = TestBed.createComponent(WorkHeatmap);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
  });

  function squares(): number {
    return element.querySelectorAll('rect').length;
  }

  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  }

  async function load(content: object): Promise<HTMLSelectElement[]> {
    http.expectOne('/content/werk.json').flush(content);
    await settle(fixture);
    return Array.from(element.querySelectorAll('select'));
  }

  it('opens on the whole of the newest year', async () => {
    await load(HEATMAPS);
    expect(element.querySelector('h2')?.textContent).toBe('Waar ik heb gewerkt');
    expect(squares()).toBe(3);
    const [year, period] = Array.from(element.querySelectorAll('select'));
    expect(Array.from(year.options).map((option) => option.textContent?.trim())).toEqual([
      '2026',
      '2025',
    ]);
    expect(year.value).toBe('2026');
    expect(Array.from(period.options).map((option) => option.textContent?.trim())).toEqual([
      'Het hele jaar',
      'mei',
      'oktober',
    ]);
    expect(period.value).toBe('');
    expect(element.querySelector('svg')?.getAttribute('aria-label')).toContain(
      '3 vlakken van 4 bij 4 meter',
    );
    expect(element.querySelector('svg')?.getAttribute('aria-label')).toContain('heel 2026');
  });

  it('shows one month, and goes back to the whole year', async () => {
    const [, period] = await load(HEATMAPS);
    choose(period, '10');
    await settle(fixture);
    expect(squares()).toBe(1);
    expect(element.querySelector('rect')?.getAttribute('fill-opacity')).toBe('1');
    expect(element.querySelector('svg')?.getAttribute('aria-label')).toContain('oktober 2026');
    choose(period, '');
    await settle(fixture);
    expect(squares()).toBe(3);
  });

  it('offers only the months of the chosen year, and starts on the whole year again', async () => {
    const [year, period] = await load(HEATMAPS);
    choose(period, '5');
    await settle(fixture);
    choose(year, '2025');
    await settle(fixture);
    expect(Array.from(period.options).map((option) => option.textContent?.trim())).toEqual([
      'Het hele jaar',
      'september',
    ]);
    expect(period.value).toBe('');
    expect(squares()).toBe(1);
    expect(element.querySelector('svg')?.getAttribute('aria-label')).toContain('heel 2025');
  });

  it('shows nothing without any work', async () => {
    await load({ map: null, years: [] });
    expect(element.textContent?.trim()).toBe('');
  });

  it('shows nothing when the data cannot be loaded', async () => {
    http.expectOne('/content/werk.json').flush(null, { status: 404, statusText: 'Not Found' });
    await settle(fixture);
    expect(element.textContent?.trim()).toBe('');
  });
});
