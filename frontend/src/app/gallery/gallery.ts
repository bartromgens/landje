import { Component, computed, inject } from '@angular/core';
import { PhotoGrid } from '../photo-grid/photo-grid';
import { Photos } from '../photos';
import { bySeason } from './seasons';

/** All photos, newest season first. */
@Component({
  imports: [PhotoGrid],
  selector: 'app-gallery',
  styleUrl: './gallery.scss',
  templateUrl: './gallery.html',
})
export class Gallery {
  protected readonly photos = inject(Photos);
  protected readonly seasons = computed(() => bySeason(this.photos.album()));
}
