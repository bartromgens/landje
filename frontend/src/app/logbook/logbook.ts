import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FadeIn } from '../fade-in';
import { LogbookEntries, longDate } from '../logbook-entries';
import { VisitYears } from '../visit-years/visit-years';
import { WorkHeatmap } from '../work-heatmap/work-heatmap';
import { largestImage, Photo, photoAlt, Photos, photoSrcset, photoUrl } from '../photos';

/** All logbook entries, newest first. */
@Component({
  imports: [FadeIn, RouterLink, VisitYears, WorkHeatmap],
  selector: 'app-logbook',
  styleUrl: './logbook.scss',
  templateUrl: './logbook.html',
})
export class Logbook {
  protected readonly entries = inject(LogbookEntries).all;
  protected readonly photos = inject(Photos);
  protected readonly alt = photoAlt;
  protected readonly srcset = photoSrcset;
  protected readonly longDate = longDate;

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }
}
