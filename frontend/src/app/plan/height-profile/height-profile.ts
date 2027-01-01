import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import text from '../../../../public/content/hoogte.md' with { loader: 'text' };
import { injectLinkFollower, parsePageText } from '../../page-text';
import { PlanPills } from '../../plan-pills/plan-pills';
import { Greppel } from '../greppel/greppel';
import { OverviewFile } from '../overview';
import { ProfileFile } from '../profile-file';
import { drawingOf, mapOf } from './drawing';

/** The page on why a few decimetres matter, with a height profile from A to B. */
@Component({
  host: { '(click)': 'follow($event)' },
  imports: [Greppel, PlanPills],
  selector: 'app-height-profile',
  styleUrl: './height-profile.scss',
  templateUrl: './height-profile.html',
})
export class HeightProfile {
  protected readonly follow = injectLinkFollower();
  protected readonly text = parsePageText(text);
  private readonly data = toSignal(inject(ProfileFile).profile, { initialValue: null });
  private readonly overview = toSignal(inject(OverviewFile).overview, { initialValue: null });

  protected readonly drawing = computed(() => {
    const data = this.data();
    return data ? drawingOf(data) : null;
  });

  protected readonly map = computed(() => {
    const data = this.data();
    const overview = this.overview();
    return data && overview ? mapOf(overview, data) : null;
  });
}
