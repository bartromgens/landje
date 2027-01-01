import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Entry, LogbookEntries, longDate } from '../logbook-entries';
import { PageAddress } from '../page-address';
import { PhotoGrid } from '../photo-grid/photo-grid';
import { Photos } from '../photos';
import { WorkMap } from '../work-map/work-map';

/** One logbook entry, named by the route parameter `slug`. */
@Component({
  imports: [MatIconModule, PhotoGrid, RouterLink, WorkMap],
  selector: 'app-log-entry',
  styleUrl: './log-entry.scss',
  templateUrl: './log-entry.html',
})
export class LogEntry {
  private readonly photos = inject(Photos);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  protected readonly entries = inject(LogbookEntries).all;
  protected readonly entry = computed(() =>
    this.entries()?.find((entry) => entry.slug === this.params().get('slug')),
  );
  /** Where the entry is in the logbook, which is newest first; -1 without an entry. */
  private readonly index = computed(() => {
    const entry = this.entry();
    return entry ? this.entries()!.indexOf(entry) : -1;
  });
  /** The next older entry. */
  protected readonly earlier = computed(() =>
    this.index() < 0 ? undefined : this.entries()![this.index() + 1],
  );
  /** The next newer entry. */
  protected readonly later = computed(() =>
    this.index() < 0 ? undefined : this.entries()![this.index() - 1],
  );
  protected readonly entryPhotos = computed(() =>
    (this.entry()?.photos ?? []).flatMap((id) => this.photos.find(id) ?? []),
  );
  protected readonly longDate = longDate;

  constructor() {
    const address = inject(PageAddress);
    effect(() => {
      // Also again for another unknown entry.
      this.params();
      if (this.entries() && !this.entry()) {
        address.hide();
      }
    });
  }

  /** What a screen reader says for an arrow. */
  protected label(direction: string, entry: Entry): string {
    return `${direction}: ${longDate(entry.date)}, ${entry.title}`;
  }
}
