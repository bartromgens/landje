import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Entry, longDate } from '../logbook-entries';

/** Radius in pixels of a dot for a visit of one hour; the area grows with the length. */
const HOUR_RADIUS = 5;
/** The radius of the open dot for a visit without a track. */
const OPEN_RADIUS = 3;
/** On a phone the dots are a third smaller. */
const PHONE_SCALE = 2 / 3;
/** Shrunk less than the others: the hole in the open dot would all but close. */
const PHONE_OPEN_RADIUS = 2.5;
const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

interface Dot {
  slug: string;
  /** Where on the axis from January to December, in percent. */
  x: number;
  radius: number;
  /** Without a track, so without a length. */
  open: boolean;
  /** For example "8 mei 2026, De tweede poel gegraven, 5 uur". */
  text: string;
}

interface Row {
  year: number;
  count: number;
  dots: Dot[];
}

/** The radius of the dot of a visit of this many minutes. */
export function dotRadius(minutes: number): number {
  return HOUR_RADIUS * Math.sqrt(minutes / 60);
}

/** For example "5 uur", "1 uur 20 min" or "45 min". */
export function lengthText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) {
    return `${rest} min`;
  }
  return rest ? `${hours} uur ${rest} min` : `${hours} uur`;
}

/** Where a date falls between the start of January and the end of December, in percent. */
function position(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return ((month - 1 + (day - 0.5) / days) / 12) * 100;
}

/** One row for each year with a visit, with a dot for each visit on its date. */
@Component({
  imports: [RouterLink],
  selector: 'app-visit-years',
  styleUrl: './visit-years.scss',
  templateUrl: './visit-years.html',
})
export class VisitYears {
  /** The log entries; those with a length have a track. */
  readonly entries = input.required<Entry[]>();

  protected readonly months = MONTHS;
  /** Where one month ends and the next begins, in percent of the axis. */
  protected readonly monthLines = MONTHS.slice(1).map((_, i) => ((i + 1) / 12) * 100);

  /** The same width as in the styles. */
  private readonly phone = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 599px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  private readonly scale = computed(() => (this.phone() ? PHONE_SCALE : 1));
  protected readonly legend = computed(() =>
    [1, 4].map((hours) => ({
      radius: dotRadius(hours * 60) * this.scale(),
      text: `${hours} uur`,
    })),
  );
  protected readonly openRadius = computed(() => (this.phone() ? PHONE_OPEN_RADIUS : OPEN_RADIUS));
  /** The radius of a visit of 6 hours, which sets the height of a row. */
  protected readonly longest = computed(() => Math.ceil(dotRadius(6 * 60) * this.scale()));
  /** The text of the dot that has the pointer or the focus. */
  protected readonly active = signal<string | null>(null);

  protected readonly rows = computed<Row[]>(() => {
    const years = new Map<number, Dot[]>();
    for (const entry of this.entries()) {
      const year = Number(entry.date.slice(0, 4));
      const minutes = entry.minutes;
      const text = [
        longDate(entry.date),
        entry.title,
        minutes === null ? null : lengthText(minutes),
      ]
        .filter((part) => part !== null)
        .join(', ');
      const dot: Dot = {
        slug: entry.slug,
        x: position(entry.date),
        radius: minutes === null ? this.openRadius() : dotRadius(minutes) * this.scale(),
        open: minutes === null,
        text,
      };
      years.set(year, [...(years.get(year) ?? []), dot]);
    }
    return (
      [...years]
        .sort(([a], [b]) => b - a)
        // Longer visits first, so a short visit stays visible and clickable on top of a long one.
        .map(([year, dots]) => ({
          year,
          count: dots.length,
          dots: [...dots].sort((a, b) => b.radius - a.radius),
        }))
    );
  });
}
