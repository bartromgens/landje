import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { settle, testProviders } from '../testing';
import { PlanPills } from './plan-pills';

describe('PlanPills', () => {
  async function open(url: string): Promise<HTMLElement> {
    TestBed.configureTestingModule({ imports: [PlanPills], providers: testProviders });
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: '**', children: [] }]);
    await router.navigateByUrl(url);
    const fixture = TestBed.createComponent(PlanPills);
    await settle(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  const names = ['Het plan', 'Beheerplan', 'Bodem', 'Water en poelen', 'Hoogte en planten'];

  it.each([
    ['/plan', 'Het plan'],
    ['/plan/beheerplan#44-poelen', 'Beheerplan'],
    ['/plan/bodem', 'Bodem'],
    ['/plan/water?fbclid=1', 'Water en poelen'],
    ['/plan/hoogte', 'Hoogte en planten'],
  ])('shows all pages on %s, and marks that one', async (url, current) => {
    const element = await open(url);
    expect(element.querySelector('nav')?.getAttribute('aria-label')).toBe("Pagina's over het plan");
    const pills = Array.from(element.querySelectorAll('a.pill'));
    expect(pills.map((pill) => pill.textContent)).toEqual(names);
    for (const marked of ['[aria-current="page"]', '.filled']) {
      const found = Array.from(element.querySelectorAll(marked), (pill) => pill.textContent);
      expect(found).toEqual([current]);
    }
    // These classes hide the row, or the pill "Het plan", on a phone.
    expect(element.querySelector('nav')?.classList.contains('below')).toBe(url !== '/plan');
    expect(element.querySelector('.overview')?.textContent).toBe('Het plan');
  });

  it('is empty on other pages', async () => {
    const element = await open('/achtergrond');
    expect(element.querySelector('nav')).toBeNull();
  });
});
