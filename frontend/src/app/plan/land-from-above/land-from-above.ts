import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import text from '../../../../public/content/boven.md' with { loader: 'text' };
import { parsePageText } from '../../page-text';
import { OVERVIEW_FOLDER, OverviewFile } from '../overview';

/** The land from above: the aerial photo and the height map in the same crop, with a slider to wipe from one to the other. */
@Component({
  selector: 'app-land-from-above',
  styleUrl: './land-from-above.scss',
  templateUrl: './land-from-above.html',
})
export class LandFromAbove {
  protected readonly overview = toSignal(inject(OverviewFile).overview, { initialValue: null });
  protected readonly folder = OVERVIEW_FOLDER;
  protected readonly text = parsePageText(text);
  /** How much of the aerial photo shows on the left, from 0 to 100 percent. */
  protected readonly position = signal(50);
  protected readonly trees = signal(false);

  protected readonly gradient = computed(() => {
    const legend = this.overview()?.legend ?? [];
    const top = legend.at(-1)?.height ?? 1;
    const stops = legend.map((stop) => `${stop.colour} ${(stop.height / top) * 100}%`);
    return `linear-gradient(to right, ${stops.join(', ')})`;
  });

  /** The heights named under the legend, placed along its length. */
  protected readonly ticks = computed(() => {
    const top = this.overview()?.legend.at(-1)?.height ?? 1;
    return [
      { at: 0, label: '0' },
      { at: 0.4, label: '+0,4' },
      { at: 0.7, label: '+0,7' },
    ].map((tick) => ({ ...tick, left: Math.min((tick.at / top) * 100, 100) }));
  });

  /** Dragging on the picture itself; the page still scrolls up and down (touch-action: pan-y). */
  protected slide(event: PointerEvent): void {
    const target = event.currentTarget as HTMLElement;
    if (event.type === 'pointerdown') {
      target.setPointerCapture(event.pointerId);
    } else if (!target.hasPointerCapture(event.pointerId)) {
      return;
    }
    const box = target.getBoundingClientRect();
    const share = ((event.clientX - box.left) / box.width) * 100;
    this.position.set(Math.round(Math.min(Math.max(share, 0), 100)));
  }

  protected setPosition(input: EventTarget | null): void {
    this.position.set(Number((input as HTMLInputElement).value));
  }
}
