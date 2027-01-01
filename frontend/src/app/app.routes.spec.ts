import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { testProviders } from './testing';

describe('the page on height and plants', () => {
  it('has its own address', async () => {
    TestBed.configureTestingModule({ providers: [...testProviders, provideRouter(routes)] });
    const harness = await RouterTestingHarness.create('/plan/hoogte');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Hoogte en planten');
  });
});

describe('document pages', () => {
  it.each([
    ['/plan/beheerplan', 'Beheerplan Land Kooiweg'],
    ['/plan/bodem', 'Bodem'],
    ['/plan/water', 'Water en poelen'],
    ['/achtergrond', 'Achtergrond'],
  ])('%s shows the document from docs/', async (path, title) => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const harness = await RouterTestingHarness.create(path);
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe(title);
  });
});
