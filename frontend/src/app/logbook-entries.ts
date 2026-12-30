import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, Observable, of, shareReplay } from 'rxjs';

export interface Entry {
  /** The last part of the address of the entry. */
  slug: string;
  date: string;
  title: string;
  paragraphs: string[];
  /** IDs of photos in photos.json. */
  photos: string[];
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
