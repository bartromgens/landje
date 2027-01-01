import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, of, shareReplay } from 'rxjs';
import type { ProfileData } from './height-profile/profile';
import { OVERVIEW_FOLDER } from './overview';

/** `profiel.json`, asked for once by both pages that draw it. Null when it is not there. */
@Injectable({ providedIn: 'root' })
export class ProfileFile {
  // A static file, not part of the API, so it does not go through the generated client.
  readonly profile = inject(HttpClient)
    .get<ProfileData>(`${OVERVIEW_FOLDER}/profiel.json`)
    .pipe(
      catchError(() => of(null)),
      shareReplay(1),
    );
}
