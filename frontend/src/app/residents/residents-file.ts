import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { parseResidents } from './species';

/**
 * bewoners.md, read once. Going back to the page then draws it at once, so that the app can return
 * to where the visitor was.
 */
@Service()
export class ResidentsFile {
  readonly text = toSignal(
    inject(HttpClient)
      .get('/content/bewoners.md', { responseType: 'text' })
      .pipe(
        map(parseResidents),
        catchError(() => of(null)),
      ),
    { initialValue: null },
  );
}
