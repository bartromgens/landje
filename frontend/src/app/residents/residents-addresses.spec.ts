import { Location } from '@angular/common';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideLocationMocks } from '@angular/common/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { settle, testPhoto, testProviders } from '../testing';
import { FOLLOW_DELAY, Residents } from './residents';

const MARKDOWN = '# Wie\n\n## Vlinders\n\n### Een\n\n![Beeld](a)\n\n## Amfibieën\n\n### Twee';

describe('Residents, the addresses of the groups', () => {
  let fixture: ComponentFixture<Residents>;
  let element: HTMLElement;
  let location: Location;
  /** Where the top of each element is on the screen, by its id or tag. */
  let tops: Record<string, number>;
  let scrolledTo: [string, ScrollIntoViewOptions | undefined][];

  const name = (found: Element) => found.id || found.tagName.toLowerCase();

  beforeEach(() => {
    tops = {};
    scrolledTo = [];
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const top = tops[name(this)] ?? 0;
      return { top, bottom: top + 100 } as DOMRect;
    });
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement, options) {
      scrolledTo.push([name(this), options as ScrollIntoViewOptions | undefined]);
    };
  });

  afterEach(() => {
    element.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  });

  async function open(path: string, group?: string, markdown = MARKDOWN): Promise<void> {
    TestBed.configureTestingModule({
      imports: [Residents],
      providers: [
        ...testProviders,
        provideLocationMocks(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(group ? { group } : {}) } },
        },
      ],
    });
    location = TestBed.inject(Location);
    location.go(path);
    fixture = TestBed.createComponent(Residents);
    element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/content/bewoners.md').flush(markdown);
    http.expectOne('/content/photos.json').flush({ photos: [testPhoto('a')], home: {} });
    await settle(fixture);
  }

  /** The visitor scrolls, until the page has looked where they are. */
  async function scroll(to: Record<string, number>): Promise<void> {
    tops = to;
    document.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(FOLLOW_DELAY);
    fixture.detectChanges();
  }

  const upShown = () => element.querySelector('.up')!.classList.contains('shown');
  const up = () => element.querySelector<HTMLButtonElement>('.up button')!;

  it('opens at the group in the address, without gliding', async () => {
    await open('/bewoners/amfibieen', 'amfibieen');
    expect(scrolledTo).toEqual([['amfibieen', undefined]]);
    expect(document.activeElement?.id).toBe('amfibieen');
  });

  it('opens an unknown group at the top', async () => {
    await open('/bewoners/vissen', 'vissen');
    expect(scrolledTo).toEqual([]);
  });

  it('puts the group of a tapped tile in the address, and glides there', async () => {
    await open('/bewoners');
    element.querySelectorAll<HTMLAnchorElement>('nav a')[1].click();
    expect(location.path()).toBe('/bewoners/amfibieen');
    expect(scrolledTo).toEqual([['amfibieen', { behavior: 'smooth' }]]);
    expect(document.activeElement?.id).toBe('amfibieen');
  });

  it('jumps for a visitor who wants less motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('motion') }));
    await open('/bewoners');
    element.querySelector<HTMLAnchorElement>('nav a')!.click();
    expect(scrolledTo).toEqual([['vlinders', { behavior: 'auto' }]]);
  });

  it('follows the scrolling, and offers the way up once the overview is gone', async () => {
    await open('/bewoners');
    vi.useFakeTimers();
    const replaced = vi.spyOn(location, 'replaceState');

    await scroll({ nav: -500, vlinders: -200, amfibieen: 900 });
    expect(location.path()).toBe('/bewoners/vlinders');
    expect(upShown()).toBe(true);

    await scroll({ nav: -900, vlinders: -600, amfibieen: 100 });
    expect(location.path()).toBe('/bewoners/amfibieen');

    await scroll({ nav: 0, vlinders: 130, amfibieen: 900 });
    expect(location.path()).toBe('/bewoners');
    expect(upShown()).toBe(false);
    // Only replaced, so the back button leaves the page in one step.
    expect(replaced).toHaveBeenCalledTimes(3);
  });

  it('leaves the address alone during a glide to a group', async () => {
    await open('/bewoners');
    vi.useFakeTimers();
    element.querySelectorAll<HTMLAnchorElement>('nav a')[1].click();
    // On the way there it passes the first group.
    await scroll({ nav: -500, vlinders: 0, amfibieen: 900 });
    expect(location.path()).toBe('/bewoners/amfibieen');
  });

  it('follows again as soon as the visitor takes over from a glide', async () => {
    await open('/bewoners');
    vi.useFakeTimers();
    element.querySelectorAll<HTMLAnchorElement>('nav a')[1].click();
    document.dispatchEvent(new Event('wheel'));
    await scroll({ nav: -500, vlinders: 0, amfibieen: 900 });
    expect(location.path()).toBe('/bewoners/vlinders');
  });

  it('goes back up to the overview, with the focus', async () => {
    await open('/bewoners/amfibieen', 'amfibieen');
    vi.useFakeTimers();
    await scroll({ nav: -900, amfibieen: 0 });
    scrolledTo = [];
    up().click();
    expect(up().getAttribute('aria-label')).toBe('Naar boven');
    expect(scrolledTo).toEqual([['nav', { behavior: 'smooth' }]]);
    expect(document.activeElement).toBe(element.querySelector('nav'));
    expect(location.path()).toBe('/bewoners');
  });

  it('has no overview or way up with one group', async () => {
    await open('/bewoners', undefined, '# T\n\n## Vlinders\n\n### Een');
    vi.useFakeTimers();
    expect(element.querySelector('nav, .up')).toBeNull();
    await scroll({ h1: -900, vlinders: 0 });
    expect(location.path()).toBe('/bewoners/vlinders');
  });

  it('does not touch the address of another page', async () => {
    await open('/bewoners');
    vi.useFakeTimers();
    location.go('/fotos');
    await scroll({ nav: -500, vlinders: 0 });
    expect(location.path()).toBe('/fotos');
  });

  const share = () => element.querySelectorAll<HTMLButtonElement>('.share')[1];
  const status = () => element.querySelectorAll('[role="status"]')[1].textContent.trim();

  it('copies the address of a group, and says so for a moment', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await open('/bewoners');
    vi.useFakeTimers();
    expect(share().getAttribute('aria-label')).toBe('Link naar Amfibieën delen');
    share().click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith(`${document.location.origin}/bewoners/amfibieen`);
    expect(status()).toBe('Link gekopieerd');
    await vi.advanceTimersByTimeAsync(3000);
    fixture.detectChanges();
    expect(status()).toBe('');
  });

  it('says so when copying does not work', async () => {
    vi.stubGlobal('navigator', {});
    await open('/bewoners');
    share().click();
    await settle(fixture);
    expect(status()).toBe('Kopiëren is niet gelukt');
  });

  it.each([
    ['opens the share menu of a phone', undefined, 0],
    ['copies nothing after closing that menu', 'AbortError', 0],
    ['copies when that menu fails', 'NotAllowedError', 1],
  ])('%s', async (_, failure, copies) => {
    const menu = vi.fn(() =>
      failure ? Promise.reject(new DOMException('', failure)) : Promise.resolve(),
    );
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share: menu, clipboard: { writeText } });
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse') }));
    await open('/bewoners');
    share().click();
    await settle(fixture);
    expect(menu).toHaveBeenCalledWith({
      title: 'Amfibieën · Wie',
      url: `${document.location.origin}/bewoners/amfibieen`,
    });
    expect(writeText).toHaveBeenCalledTimes(copies);
  });
});
