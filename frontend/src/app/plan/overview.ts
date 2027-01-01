import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, of, shareReplay } from 'rxjs';

export const OVERVIEW_FOLDER = '/content/boven';

/** What `manage.py fetch_relief` wrote next to the pictures. */
export interface Overview {
  width: number;
  height: number;
  /** The crop in RD New: west, south, east, north. */
  bounds: [number, number, number, number];
  legend: { height: number; colour: string }[];
  treeColour: string;
}

/** `boven.json`, asked for once by both drawings that use the height map. Null when it is not there. */
@Injectable({ providedIn: 'root' })
export class OverviewFile {
  // A static file, not part of the API, so it does not go through the generated client.
  readonly overview = inject(HttpClient)
    .get<Overview>(`${OVERVIEW_FOLDER}/boven.json`)
    .pipe(
      catchError(() => of(null)),
      shareReplay(1),
    );
}
