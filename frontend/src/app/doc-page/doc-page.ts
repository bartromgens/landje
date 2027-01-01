import { DOCUMENT } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { PlanPills } from '../plan-pills/plan-pills';
import { showHeading } from '../show-heading';
import { parseDoc } from './doc';

/** Shows a document from `docs/`, given as Markdown in the route data `markdown`. */
@Component({
  host: { '(click)': 'follow($event)' },
  imports: [PlanPills],
  selector: 'app-doc-page',
  styleUrl: './doc-page.scss',
  templateUrl: './doc-page.html',
})
export class DocPage {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly markdown = toSignal(
    inject(ActivatedRoute).data.pipe(map((data) => data['markdown'] as string)),
    { requireSync: true },
  );
  protected readonly doc = computed(() => parseDoc(this.markdown()));
  protected readonly contents = computed(() =>
    this.doc().blocks.filter((block) => block.kind === 'heading' && block.depth === 2),
  );

  /** Scrolls to a section, and opens links to other pages without reloading the site. */
  protected follow(event: MouseEvent): void {
    const href = (event.target as Element).closest('a')?.getAttribute('href');
    // A link with routerLink, such as a pill, has already been handled.
    if (
      !href ||
      event.defaultPrevented ||
      event.button ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    if (href.startsWith('#')) {
      event.preventDefault();
      showHeading(this.document, href.slice(1));
    } else if (href.startsWith('/')) {
      event.preventDefault();
      void this.router.navigateByUrl(href);
    }
  }
}
