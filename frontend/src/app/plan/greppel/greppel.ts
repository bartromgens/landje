import { Component, input } from '@angular/core';
import type { Zoom } from '../height-profile/drawing';

/** One greppel enlarged, with the plants at their height. */
@Component({
  selector: 'app-greppel',
  styleUrl: './greppel.scss',
  templateUrl: './greppel.html',
})
export class Greppel {
  readonly zoom = input.required<Zoom>();
}
