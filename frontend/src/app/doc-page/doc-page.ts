import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { injectLinkFollower } from '../page-text';
import { PlanPills } from '../plan-pills/plan-pills';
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
  /** Scrolls to a section, and opens links to other pages without reloading the site. */
  protected readonly follow = injectLinkFollower();
  private readonly markdown = toSignal(
    inject(ActivatedRoute).data.pipe(map((data) => data['markdown'] as string)),
    { requireSync: true },
  );
  protected readonly doc = computed(() => parseDoc(this.markdown()));
  protected readonly contents = computed(() =>
    this.doc().blocks.filter((block) => block.kind === 'heading' && block.depth === 2),
  );
}
