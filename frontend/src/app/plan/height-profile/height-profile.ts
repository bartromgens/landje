import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { PlanPills } from '../../plan-pills/plan-pills';
import { Greppel } from '../greppel/greppel';
import { OverviewFile } from '../overview';
import { ProfileFile } from '../profile-file';
import { drawingOf, mapOf } from './drawing';

/** The page on why a few decimetres matter, with a height profile from A to B. */
@Component({
  imports: [Greppel, PlanPills, RouterLink],
  selector: 'app-height-profile',
  styleUrl: './height-profile.scss',
  templateUrl: './height-profile.html',
})
export class HeightProfile {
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
