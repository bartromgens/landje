import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { BACKGROUND_PAGES } from '../read-also/background-pages';

const PAGES = [{ path: '/plan', label: 'Het plan' }, ...BACKGROUND_PAGES];

/**
 * The row of pills below the title of "Het plan" and the pages below it. Empty elsewhere, so the
 * document page can always include it.
 */
@Component({
  imports: [RouterLink],
  selector: 'app-plan-pills',
  styleUrl: './plan-pills.scss',
  templateUrl: './plan-pills.html',
})
export class PlanPills {
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly pages = PAGES;
  protected readonly current = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    return PAGES.find((page) => page.path === path)?.path;
  });
}
