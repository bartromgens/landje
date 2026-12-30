import { TestBed } from '@angular/core/testing';
import { Residents } from './residents';

describe('Residents', () => {
  it('links to the species and the photos on Waarneming.nl', async () => {
    const fixture = TestBed.createComponent(Residents);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toBe('Wie woont hier');
    const links = Array.from(element.querySelectorAll('a'), (link) => [
      link.textContent.trim(),
      link.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Alle soorten op Waarneming.nl', 'https://waarneming.nl/locations/users/71699/species/'],
      [
        "Foto's op Waarneming.nl",
        'https://waarneming.nl/locations/users/71699/photos/?date_after=2000-01-01',
      ],
    ]);
  });
});
