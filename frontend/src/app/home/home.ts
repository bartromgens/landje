import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { catchError, of } from 'rxjs';

interface Health {
  status: string;
  version: string;
  db: string;
}

@Component({
  imports: [MatCardModule],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  // /healthz is part of gantry's contract, not of the OpenAPI schema.
  protected readonly health = toSignal(
    inject(HttpClient)
      .get<Health>('/healthz')
      .pipe(catchError(() => of(null))),
    { initialValue: undefined },
  );
}
