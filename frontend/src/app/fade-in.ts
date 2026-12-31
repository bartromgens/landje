import { Directive, signal } from '@angular/core';

/**
 * Fades a photo in over the colour behind it, unless the browser had it already.
 * The animation is in styles.scss, which leaves it out for visitors who want less motion.
 */
@Directive({
  selector: 'img[appFadeIn]',
  host: {
    '[class.loading]': "state() === 'loading'",
    '[class.fade-in]': "state() === 'fade-in'",
    '(load)': 'loaded($event.target)',
    // Shows the description of a photo that cannot be loaded.
    '(error)': "state.set('shown')",
  },
})
export class FadeIn {
  protected readonly state = signal<'loading' | 'shown' | 'fade-in'>('loading');
  private readonly created = performance.now();

  protected loaded(target: EventTarget | null): void {
    // Only the first time: a wider screen may load a larger file later.
    if (this.state() === 'loading') {
      const { currentSrc } = target as HTMLImageElement;
      this.state.set(this.wasCached(currentSrc) ? 'shown' : 'fade-in');
    }
  }

  /** True when the file was there before this image, or came from the cache of the browser. */
  private wasCached(url: string): boolean {
    const request = performance.getEntriesByName(url).at(-1) as
      PerformanceResourceTiming | undefined;
    // Without an entry nothing was requested. A cached file has a size but was not transferred.
    return (
      !request ||
      request.responseEnd < this.created ||
      (request.transferSize === 0 && request.decodedBodySize > 0)
    );
  }
}
