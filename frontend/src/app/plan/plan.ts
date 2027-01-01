import { NgTemplateOutlet } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import heightText from '../../../public/content/hoogte-kort.md' with { loader: 'text' };
import { FadeIn } from '../fade-in';
import { injectLinkFollower, parsePageText } from '../page-text';
import { PlanPills } from '../plan-pills/plan-pills';
import { largestImage, Photo, photoAlt, Photos, photoSrcset, photoUrl } from '../photos';
import { Greppel } from './greppel/greppel';
import { drawingOf } from './height-profile/drawing';
import { LandFromAbove } from './land-from-above/land-from-above';
import { ProfileFile } from './profile-file';
import { parsePlan } from './sections';

@Component({
  host: { '(click)': 'follow($event)' },
  imports: [FadeIn, Greppel, LandFromAbove, NgTemplateOutlet, PlanPills],
  selector: 'app-plan',
  styleUrl: './plan.scss',
  templateUrl: './plan.html',
})
export class Plan {
  protected readonly photos = inject(Photos);
  protected readonly follow = injectLinkFollower();
  protected readonly heightText = parsePageText(heightText);
  protected readonly plan = toSignal(
    inject(HttpClient)
      .get('/content/plan.md', { responseType: 'text' })
      .pipe(
        map(parsePlan),
        catchError(() => of(null)),
      ),
    { initialValue: undefined },
  );
  private readonly profile = toSignal(inject(ProfileFile).profile, { initialValue: null });
  protected readonly zoom = computed(() => {
    const profile = this.profile();
    return profile ? drawingOf(profile)?.zoom : null;
  });
  protected readonly alt = photoAlt;
  protected readonly srcset = photoSrcset;

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }
}
