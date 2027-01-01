import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../app.routes';
import { BACKGROUND_PAGES } from './background-pages';
import { ReadAlso } from './read-also';

@Component({ template: '' })
class Blank {}

describe('ReadAlso', () => {
  let fixture: ComponentFixture<ReadAlso>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReadAlso],
      providers: [provideRouter([{ path: '**', component: Blank }])],
    });
    fixture = TestBed.createComponent(ReadAlso);
  });

  async function linksOn(url: string): Promise<string[]> {
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return Array.from(element.querySelectorAll('a'), (a) => a.textContent.trim());
  }

  it.each([
    ['/plan/beheerplan', ['Bodem', 'Water en poelen', 'Hoogte en planten']],
    ['/plan/bodem', ['Beheerplan', 'Water en poelen', 'Hoogte en planten']],
    ['/plan/water', ['Beheerplan', 'Bodem', 'Hoogte en planten']],
    ['/plan/hoogte', ['Beheerplan', 'Bodem', 'Water en poelen']],
    ['/plan/beheerplan#44-poelen', ['Bodem', 'Water en poelen', 'Hoogte en planten']],
  ])('links on %s to the other three', async (url, labels) => {
    expect(await linksOn(url)).toEqual(labels);
  });

  it.each(['/plan', '/achtergrond', '/logboek'])('shows nothing on %s', async (url) => {
    expect(await linksOn(url)).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent.trim()).toBe('');
  });

  it('lists only pages that exist', () => {
    const pages = routes.map((route) => `/${route.path}`);
    for (const page of BACKGROUND_PAGES) {
      expect(pages).toContain(page.path);
    }
  });
});
