import { DOCUMENT } from '@angular/common';
import { afterNextRender, Component, ElementRef, inject, Injector, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  IsActiveMatchOptions,
  NavigationEnd,
  NavigationStart,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Auth } from './auth';
import { Meadow } from './meadow/meadow';
import { PageAddress } from './page-address';
import { BACKGROUND_PAGES } from './read-also/background-pages';
import { ReadAlso } from './read-also/read-also';
import { showHeading } from './show-heading';

@Component({
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatToolbarModule,
    Meadow,
    ReadAlso,
  ],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  /** The pages in the toolbar, and in the menu on phones. */
  protected readonly navigation = [
    { path: '/fotos', label: "Foto's" },
    { path: '/logboek', label: 'Logboek' },
    { path: '/plan', label: 'Het plan', children: BACKGROUND_PAGES },
    { path: '/bewoners', label: 'Wie woont hier' },
    { path: '/achtergrond', label: 'Achtergrond' },
  ];
  /** Marks a page only on its own address, not on the pages below it. */
  protected readonly onlyItself: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
  /** The same, or also on the pages below it. */
  protected readonly withPagesBelow: IsActiveMatchOptions = {
    ...this.onlyItself,
    paths: 'subset',
  };
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly page = viewChild<ElementRef<HTMLElement>>('page');

  /** Where each visited page was scrolled to, by navigation ID. */
  private readonly positions = new Map<number, number>();
  private current = 0;
  private target = 0;
  /** Whether the visitor is going back or forward to a position that is still known. */
  private returning = false;

  constructor() {
    // The page scrolls inside <main>, so the router cannot manage the position itself:
    // a new page starts at the top or at the heading in its address, and going back returns to
    // where the visitor was.
    const injector = inject(Injector);
    const address = inject(PageAddress);
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.positions.set(this.current, this.scrollElement()?.scrollTop ?? 0);
        const position = this.positions.get(event.restoredState?.navigationId ?? -1);
        this.returning = position !== undefined;
        this.target = position ?? 0;
      } else if (event instanceof NavigationEnd) {
        this.current = event.id;
        // The first page came with the right head from the backend. Leaving it matters for an
        // address that does not exist: the router shows home there, but it stays `noindex`.
        if (event.id > 1) {
          address.show(event.urlAfterRedirects);
        }
        const heading = this.returning
          ? null
          : this.router.parseUrl(event.urlAfterRedirects).fragment;
        afterNextRender(
          () => {
            const element = this.scrollElement();
            if (element && !(heading && showHeading(this.document, heading))) {
              element.scrollTop = this.target;
            }
          },
          { injector },
        );
      }
    });
  }

  private scrollElement(): HTMLElement | undefined {
    return this.page()?.nativeElement;
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigate(['/']);
  }
}
