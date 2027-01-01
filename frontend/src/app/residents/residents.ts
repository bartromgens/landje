import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { catchError, map, of } from 'rxjs';
import waarneming from '../../../public/content/waarneming.md' with { loader: 'text' };
import { FadeIn } from '../fade-in';
import { parsePageText } from '../page-text';
import { openViewer } from '../photo-viewer/photo-viewer';
import { largestImage, Photo, Photos, photoSrcset, photoUrl } from '../photos';
import { showHeading } from '../show-heading';
import { parseResidents } from './species';

/** The species on the land, from bewoners.md, and links to the lists on Waarneming.nl. */
@Component({
  imports: [FadeIn],
  selector: 'app-residents',
  styleUrl: './residents.scss',
  templateUrl: './residents.html',
})
export class Residents {
  private readonly photos = inject(Photos);
  private readonly dialog = inject(MatDialog);
  private readonly document = inject(DOCUMENT);
  private readonly text = toSignal(
    inject(HttpClient)
      .get('/content/bewoners.md', { responseType: 'text' })
      .pipe(
        map(parseResidents),
        catchError(() => of(null)),
      ),
    { initialValue: null },
  );

  protected readonly title = computed(() => this.text()?.title || 'Wie woont hier');
  protected readonly introduction = computed(() => this.text()?.introduction ?? []);
  /** The groups, each species with its photo from photos.json, when that exists. */
  protected readonly groups = computed(() =>
    (this.text()?.groups ?? []).map((group) => ({
      ...group,
      species: group.species.map((species) => {
        const found = this.photos.find(species.photo?.id ?? null);
        return {
          ...species,
          // The description in bewoners.md is what the photo shows on this page.
          image: found && { ...found, alt: species.photo!.description || found.alt },
          // Keeps the space of the photo until photos.json says whether it exists.
          waiting: !!species.photo && !this.photos.loaded(),
        };
      }),
    })),
  );
  /** Every photo on the page, to swipe through. */
  private readonly series = computed(() =>
    this.groups().flatMap((group) => group.species.flatMap((species) => species.image ?? [])),
  );
  protected readonly srcset = photoSrcset;
  protected readonly waarneming = parsePageText(waarneming);

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }

  protected open(photo: Photo): void {
    openViewer(this.dialog, this.series(), this.series().indexOf(photo));
  }

  /** Scrolls to a group. A click that opens a new tab keeps doing that. */
  protected jump(event: MouseEvent, id: string): void {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      showHeading(this.document, id);
    }
  }
}
