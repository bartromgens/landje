import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LogbookEntries, longDate } from '../logbook-entries';
import { PhotoGrid } from '../photo-grid/photo-grid';
import { Photos } from '../photos';

/** One logbook entry, named by the route parameter `slug`. */
@Component({
  imports: [PhotoGrid, RouterLink],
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
  protected readonly entryPhotos = computed(() =>
    (this.entry()?.photos ?? []).flatMap((id) => this.photos.find(id) ?? []),
  );
  protected readonly longDate = longDate;
}
