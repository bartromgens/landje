import { Component, computed, input } from '@angular/core';
import { WorkMapData } from '../logbook-entries';

/** The land from above, with darker squares where the work took longer. */
@Component({
  imports: [],
  selector: 'app-work-map',
  styleUrl: './work-map.scss',
  templateUrl: './work-map.html',
})
export class WorkMap {
  readonly map = input.required<WorkMapData>();
  /** What the map shows, for people who cannot see it. */
  readonly description = input(
    'Kaartje van het land, met vlakken op de plekken waar ik aan het werk was',
  );

  /** With room for the line around the land. */
  protected readonly viewBox = computed(
    () => `-2 -2 ${this.map().width + 4} ${this.map().height + 4}`,
  );
  protected readonly outlines = computed(() => this.map().outlines.map((ring) => ring.join(' ')));
}
