import { TestBed } from '@angular/core/testing';
import { WorkMap } from './work-map';

describe('WorkMap', () => {
  it('draws the outline, and darker squares where the work took longer', async () => {
    const fixture = TestBed.createComponent(WorkMap);
    fixture.componentRef.setInput('map', {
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
      cells: [
        [2, 3, 5],
        [3, 3, 1],
      ],
    });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('svg')?.getAttribute('viewBox')).toBe('-2 -2 44 64');
    expect(element.querySelector('polygon')?.getAttribute('points')).toBe('0,0 40,0 40,60 0,0');
    const [busy, quiet] = Array.from(element.querySelectorAll('rect'));
    const names = ['x', 'y', 'width', 'height', 'fill-opacity'];
    expect(names.map((name) => busy.getAttribute(name))).toEqual(['8', '12', '4', '4', '1']);
    expect(quiet.getAttribute('fill-opacity')).toBe('0.2');
  });
});
