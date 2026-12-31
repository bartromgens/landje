import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, Observable, of, shareReplay } from 'rxjs';

/** Where the work was done, in metres from the north-west corner of the land. */
export interface WorkMapData {
  width: number;
  height: number;
  outlines: [number, number][][];
  /** The size of a square. */
  cell: number;
  /** Column, row, and a level from 1 to 5. */
  cells: [number, number, number][];
}

export interface Entry {
  /** The last part of the address of the entry. */
  slug: string;
  date: string;
  title: string;
  paragraphs: string[];
  /** IDs of photos in photos.json. */
  photos: string[];
  map: WorkMapData | null;
  /** The time between the first and last point of the track; null without a track. */
  minutes: number | null;
}

/** The logbook that `manage.py import_photos` wrote to public/content/, newest entry first. */
@Service()
export class LogbookEntries {
  // A static file, not part of the API, so it does not go through the generated client.
  private readonly entries$ = inject(HttpClient)
    .get<{ entries: Entry[] }>('/content/logboek.json')
    .pipe(
      map((content) => content.entries),
      catchError(() => of(null)),
      shareReplay(1),
    );

  /** Undefined while loading, null when loading failed. */
  readonly all = toSignal(this.entries$, { initialValue: undefined });

  title(slug: string): Observable<string> {
    return this.entries$.pipe(
      map((entries) => entries?.find((entry) => entry.slug === slug)?.title ?? 'Logboek'),
    );
  }
}

/** For example "30 oktober 2026". */
export function longDate(date: string): string {
  return new Date(date).toLocaleDateString('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
