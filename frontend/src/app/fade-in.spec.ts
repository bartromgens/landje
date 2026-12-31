import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FadeIn } from './fade-in';

@Component({
  imports: [FadeIn],
  template: '<img appFadeIn src="/photo.webp" alt="" />',
})
class Host {}

describe('FadeIn', () => {
  let fixture: ComponentFixture<Host>;
  let image: HTMLImageElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
  });

  afterEach(() => vi.restoreAllMocks());

  async function load(entry?: Partial<PerformanceResourceTiming>): Promise<void> {
    vi.spyOn(performance, 'getEntriesByName').mockReturnValue(
      entry ? [entry as PerformanceResourceTiming] : [],
    );
    image.dispatchEvent(new Event('load'));
    await fixture.whenStable();
  }

  const fromNetwork = () => ({
    responseEnd: performance.now(),
    transferSize: 900,
    decodedBodySize: 600,
  });

  it('hides the photo until it is loaded, then fades it in', async () => {
    expect(image.classList).toContain('loading');
    await load(fromNetwork());
    expect(image.classList).not.toContain('loading');
    expect(image.classList).toContain('fade-in');
  });

  it.each([
    ['came from the cache', () => ({ ...fromNetwork(), transferSize: 0 })],
    ['was downloaded before', () => ({ ...fromNetwork(), responseEnd: 0 })],
    ['was not requested', () => undefined],
  ])('shows a photo at once that %s', async (_, entry) => {
    await load(entry());
    expect(image.classList).not.toContain('loading');
    expect(image.classList).not.toContain('fade-in');
  });

  it('does not fade in again when another size loads', async () => {
    await load();
    await load(fromNetwork());
    expect(image.classList).not.toContain('fade-in');
  });

  it('shows the description of a photo that fails', async () => {
    image.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(image.classList).not.toContain('loading');
  });
});
