import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { BACKGROUND_PAGES } from './background-pages';

/** "Lees ook" at the bottom of a background page: links to the others. Empty elsewhere. */
@Component({
  imports: [RouterLink],
  selector: 'app-read-also',
  styleUrl: './read-also.scss',
  templateUrl: './read-also.html',
})
export class ReadAlso {
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly others = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    const others = BACKGROUND_PAGES.filter((page) => page.path !== path);
    return others.length < BACKGROUND_PAGES.length ? others : [];
  });
}
