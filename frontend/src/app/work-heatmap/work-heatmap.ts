import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { WorkMapData } from '../logbook-entries';
import { WorkMap } from '../work-map/work-map';

interface Period {
  /** Column, row, and a level from 1 to 5. */
  cells: [number, number, number][];
}

interface Year extends Period {
  year: number;
  /** Only the months with work, oldest first. */
  months: (Period & { month: number })[];
}

/** The work of all tracks added up, as `manage.py import_photos` wrote it to public/content/. */
interface Heatmaps {
  /** The outline of the land; null without any work. */
  map: Omit<WorkMapData, 'cells'> | null;
  /** Newest year first. */
  years: Year[];
}

/** Where I worked in a year or a month, to choose from the years and months that have work. */
@Component({
  imports: [WorkMap],
  selector: 'app-work-heatmap',
  styleUrl: './work-heatmap.scss',
  templateUrl: './work-heatmap.html',
})
export class WorkHeatmap {
  // A static file, not part of the API, so it does not go through the generated client.
  private readonly heatmaps = toSignal(
    inject(HttpClient)
      .get<Heatmaps>('/content/werk.json')
      .pipe(catchError(() => of(null))),
    { initialValue: null },
  );

  private readonly chosenYear = signal<number | null>(null);
  private readonly chosenMonth = signal<number | null>(null);

  protected readonly years = computed(() => this.heatmaps()?.years ?? []);
  /** The newest year until another one is chosen. */
  protected readonly year = computed(
    () => this.years().find((year) => year.year === this.chosenYear()) ?? this.years()[0],
  );
  /** Null for the whole year. */
  protected readonly month = computed(
    () => this.year()?.months.find((month) => month.month === this.chosenMonth()) ?? null,
  );

  protected readonly map = computed<WorkMapData | null>(() => {
    const outline = this.heatmaps()?.map;
    const period = this.month() ?? this.year();
    return outline && period ? { ...outline, cells: period.cells } : null;
  });
  protected readonly description = computed(() => {
    const map = this.map();
    if (!map) {
      return '';
    }
    const side = `${map.cell} bij ${map.cell} meter`;
    return `Kaartje van het land, met ${map.cells.length} vlakken van ${side} waar ik aan het werk was in ${this.period()}. Hoe donkerder, hoe langer.`;
  });

  protected pickYear(value: string): void {
    this.chosenYear.set(Number(value));
    this.chosenMonth.set(null);
  }

  protected pickMonth(value: string): void {
    this.chosenMonth.set(value === '' ? null : Number(value));
  }

  protected monthName(month: number): string {
    return new Date(Date.UTC(2000, month - 1)).toLocaleDateString('nl-NL', {
      month: 'long',
      timeZone: 'UTC',
    });
  }

  private period(): string {
    const month = this.month();
    return month
      ? `${this.monthName(month.month)} ${this.year().year}`
      : `heel ${this.year().year}`;
  }
}
