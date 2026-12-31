import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { settle, testProviders } from '../../testing';
import { LandFromAbove } from './land-from-above';

const OVERVIEW = {
  width: 800,
  height: 1000,
  legend: [
    { height: 0, colour: '#3168ac' },
    { height: 0.4, colour: '#62a854' },
    { height: 0.9, colour: '#c83228' },
  ],
  treeColour: '#225930',
};

describe('LandFromAbove', () => {
  let fixture: ComponentFixture<LandFromAbove>;
  let element: HTMLElement;
  let http: HttpTestingController;

  async function load(): Promise<void> {
    http.expectOne('/content/boven/boven.json').flush(OVERVIEW);
    await settle(fixture);
  }

  const slider = () => element.querySelector<HTMLInputElement>('input[type="range"]')!;
  const checkbox = () => element.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  const height = () => element.querySelector<HTMLElement>('.height')!;
  const trees = () => element.querySelector('img.trees');

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LandFromAbove], providers: testProviders });
    fixture = TestBed.createComponent(LandFromAbove);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
  });

  it('shows nothing when the pictures are not there', async () => {
    http.expectOne('/content/boven/boven.json').flush('', { status: 404, statusText: 'Not Found' });
    await settle(fixture);
    expect(element.textContent.trim()).toBe('');
  });

  it('has the heading, the text and the credits', async () => {
    await load();
    expect(element.querySelector('h2')?.textContent).toBe('Het land van boven');
    expect(element.querySelector('p')?.textContent.trim().replace(/\s+/g, ' ')).toBe(
      'Van boven zie je twee helften: grasland en populierenbos. De hoogtekaart laat zien wat je op de grond bijna niet merkt: vijf greppels lopen over de hele lengte door, ook onder de bomen. Ze liggen 30 tot 40 cm lager dan de ruggen ertussen. De hogere delen maai ik, de natte delen laat ik met rust.',
    );
    const credits = element.querySelector('.credits')!;
    expect(credits.textContent.trim().replace(/\s+/g, ' ')).toBe(
      'Luchtfoto 2026: Beeldmateriaal.nl (CC BY 4.0), bewerkt. Hoogte: AHN.',
    );
    expect(credits.querySelector('a[href="https://www.beeldmateriaal.nl"]')).not.toBeNull();
    expect(credits.querySelector('a[href="https://www.ahn.nl"]')).not.toBeNull();
  });

  it('shows the aerial photo and the height map in the same size, with alt texts', async () => {
    await load();
    const images = Array.from(element.querySelectorAll('img'));
    expect(images.map((image) => image.getAttribute('src'))).toEqual([
      '/content/boven/luchtfoto.webp',
      '/content/boven/hoogte.webp',
    ]);
    for (const image of images) {
      expect(image.getAttribute('width')).toBe('800');
      expect(image.getAttribute('height')).toBe('1000');
      expect(image.getAttribute('alt')?.length).toBeGreaterThan(10);
    }
    const frame = element.querySelector<HTMLElement>('.picture')!;
    expect(frame.style.aspectRatio.replace(/\s/g, '')).toBe('800/1000');
  });

  it('starts in the middle, with labels on both sides', async () => {
    await load();
    expect(slider().value).toBe('50');
    expect(height().style.clipPath).toMatch(/ 50%\)$/);
    const row = element.querySelector('.slider')!;
    expect(row.firstElementChild?.textContent).toBe('Luchtfoto');
    expect(row.lastElementChild?.textContent).toBe('Hoogtekaart');
    expect(slider().getAttribute('aria-label')).toBe(
      'Schuif tussen de luchtfoto en de hoogtekaart',
    );
  });

  it('wipes with the slider, so also with the keyboard', async () => {
    await load();
    slider().value = '20';
    slider().dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(height().style.clipPath).toMatch(/ 20%\)$/);
    expect(element.querySelector<HTMLElement>('.divider')?.style.left).toBe('20%');
    slider().value = '100';
    slider().dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(height().style.clipPath).toMatch(/ 100%\)$/);
  });

  it('wipes by dragging on the picture, and does not block scrolling', async () => {
    await load();
    const frame = element.querySelector<HTMLElement>('.picture')!;
    frame.getBoundingClientRect = () => new DOMRect(10, 0, 200, 250);
    let captured = false;
    frame.setPointerCapture = () => (captured = true);
    frame.hasPointerCapture = () => captured;
    const pointer = (type: string, clientX: number) =>
      frame.dispatchEvent(new MouseEvent(type, { clientX, bubbles: true }));

    pointer('pointermove', 60); // not pressed: nothing moves
    await settle(fixture);
    expect(slider().value).toBe('50');

    pointer('pointerdown', 60);
    await settle(fixture);
    expect(slider().value).toBe('25');
    pointer('pointermove', 160);
    await settle(fixture);
    expect(slider().value).toBe('75');
    pointer('pointermove', 900); // far outside: stays within the picture
    await settle(fixture);
    expect(slider().value).toBe('100');
    expect(getComputedStyle(frame).touchAction).toBe('pan-y');
  });

  it('shows the trees on the height map with the checkbox, and names them in the legend', async () => {
    await load();
    expect(checkbox().checked).toBe(false);
    expect(trees()).toBeNull();
    expect(element.querySelector('.tree-key')).toBeNull();

    checkbox().click();
    await settle(fixture);
    expect(trees()?.getAttribute('src')).toBe('/content/boven/bomen.webp');
    expect(trees()?.getAttribute('alt')).toBeTruthy();
    expect(height().contains(trees())).toBe(true); // wiped away together with the height map
    expect(element.querySelector('.tree-key')?.textContent.trim()).toBe('Bomen');
    expect(checkbox().closest('label')?.textContent.trim()).toBe('Bomen');

    checkbox().click();
    await settle(fixture);
    expect(trees()).toBeNull();
    expect(element.querySelector('.tree-key')).toBeNull();
  });

  it('has a legend in metres NAP, from the same colours as the picture', async () => {
    await load();
    const legend = element.querySelector('[data-testid="legend"]')!;
    expect(legend.querySelector('.caption')?.textContent).toContain('meters NAP');
    const bar = legend.querySelector<HTMLElement>('.bar')!;
    expect(bar.style.background).toContain('rgb(49, 104, 172) 0%');
    expect(bar.style.background).toContain('rgb(200, 50, 40) 100%');
    expect(Array.from(legend.querySelectorAll('.ticks span'), (tick) => tick.textContent)).toEqual([
      '0',
      '+0,4',
      '+0,7',
    ]);
  });
});
