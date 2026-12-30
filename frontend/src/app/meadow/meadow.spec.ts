import { TestBed } from '@angular/core/testing';
import { Meadow } from './meadow';

describe('Meadow', () => {
  it('is decoration that screen readers skip, and draws only plants it defines', () => {
    const fixture = TestBed.createComponent(Meadow);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    const plants = Array.from(element.querySelectorAll('use'), (use) => use.getAttribute('href')!);
    expect(plants.length).toBeGreaterThan(0);
    for (const plant of plants) {
      expect(element.querySelector(plant)).not.toBeNull();
    }
  });
});
