import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { FadeIn } from '../fade-in';
import { largestImage, Photo, photoAlt, Photos, photoSrcset, photoUrl } from '../photos';
import { HeightProfile } from './height-profile/height-profile';
import { LandFromAbove } from './land-from-above/land-from-above';
import { parsePlan } from './sections';

@Component({
  imports: [FadeIn, HeightProfile, LandFromAbove, RouterLink],
  selector: 'app-plan',
  styleUrl: './plan.scss',
  templateUrl: './plan.html',
})
export class Plan {
  protected readonly photos = inject(Photos);
  protected readonly plan = toSignal(
    inject(HttpClient)
      .get('/content/plan.md', { responseType: 'text' })
      .pipe(
        map(parsePlan),
        catchError(() => of(null)),
      ),
    { initialValue: undefined },
  );
  protected readonly alt = photoAlt;
  protected readonly srcset = photoSrcset;

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }
}
