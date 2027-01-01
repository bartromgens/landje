import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import homeText from '../../../public/content/home.md' with { loader: 'text' };
import { FadeIn } from '../fade-in';
import { SeasonOfYear, seasonOfYear } from '../gallery/seasons';
import { LogbookEntries, longDate } from '../logbook-entries';
import { MENU } from '../menu';
import { parsePageText } from '../page-text';
import { PhotoGrid } from '../photo-grid/photo-grid';
import { largestImage, Photo, photoAlt, Photos, photoSrcset, photoUrl } from '../photos';

const SEASONS: SeasonOfYear[] = ['Lente', 'Zomer', 'Herfst', 'Winter'];

@Component({
  imports: [FadeIn, MatIconModule, NgTemplateOutlet, PhotoGrid, RouterLink],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  protected readonly photos = inject(Photos);
  protected readonly text = parsePageText(homeText);
  /** The places of the photos in a block, while it is not known which they are. */
  protected readonly places = [0, 1, 2, 3];
  protected readonly alt = photoAlt;
  protected readonly srcset = photoSrcset;
  protected readonly longDate = longDate;
  /** Links for phones, where the toolbar only has the menu icon. */
  protected readonly pills = MENU.filter((page) => page.path !== '/achtergrond');

  private readonly wide = toSignal(
    inject(BreakpointObserver)
      .observe('(min-width: 1100px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  /**
   * The highlights in three groups, with a block after each. The grid has 4 columns on
   * a wide screen, so the first group is 8 photos there: 6 would leave half a row.
   */
  protected readonly groups = computed(() => {
    const all = this.photos.highlights();
    const first = Math.min(this.wide() ? 8 : 6, all.length);
    const second = Math.min(12, all.length);
    return [all.slice(0, first), all.slice(first, second), all.slice(second)];
  });

  /** The newest photo of each season that is not a highlight. */
  protected readonly seasonPhotos = computed(() => {
    const highlights = new Set(this.photos.highlights().map((photo) => photo.id));
    const newest = new Map<SeasonOfYear, Photo>();
    for (const photo of this.photos.album()) {
      const season = seasonOfYear(photo.date);
      if (season && !highlights.has(photo.id) && !newest.has(season)) {
        newest.set(season, photo);
      }
    }
    return SEASONS.flatMap((season) => newest.get(season) ?? []);
  });

  private readonly entries = inject(LogbookEntries).all;
  protected readonly latest = computed(() => this.entries()?.[0]);
  protected readonly latestPhoto = computed(() =>
    this.photos.find(this.latest()?.photos[0] ?? null),
  );

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }
}
