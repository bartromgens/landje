import { afterNextRender, Component, ElementRef, inject, Injector, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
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
  ],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  /** The pages in the toolbar, and in the menu on phones. */
  protected readonly navigation = [
    { path: '/plan', label: 'Het plan' },
    { path: '/fotos', label: "Foto's" },
    { path: '/logboek', label: 'Logboek' },
    { path: '/bewoners', label: 'Wie woont hier' },
    { path: '/achtergrond', label: 'Achtergrond' },
  ];
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly page = viewChild<ElementRef<HTMLElement>>('page');

  /** Where each visited page was scrolled to, by navigation ID. */
  private readonly positions = new Map<number, number>();
  private current = 0;
  private target = 0;

  constructor() {
    // The page scrolls inside <main>, so the router cannot manage the position itself:
    // a new page starts at the top, and going back returns to where the visitor was.
    const injector = inject(Injector);
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.positions.set(this.current, this.scrollElement()?.scrollTop ?? 0);
        this.target = this.positions.get(event.restoredState?.navigationId ?? -1) ?? 0;
      } else if (event instanceof NavigationEnd) {
        this.current = event.id;
        afterNextRender(
          () => {
            const element = this.scrollElement();
            if (element) {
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
