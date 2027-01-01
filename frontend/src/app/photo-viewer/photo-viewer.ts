import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { largestImage, Photo, photoAlt, photoSrcset, photoUrl } from '../photos';

export interface ViewerData {
  photos: Photo[];
  /** The photo to start with. */
  index: number;
}

/** How far a finger must move sideways, in pixels, to go to another photo. */
const SWIPE_DISTANCE = 50;

/** Opens the viewer full screen on the photo at `index`. */
export function openViewer(dialog: MatDialog, photos: Photo[], index: number): void {
  dialog.open<PhotoViewer, ViewerData>(PhotoViewer, {
    data: { photos, index },
    ariaLabel: 'Foto bekijken',
    panelClass: 'photo-viewer-panel',
    width: '100vw',
    maxWidth: '100vw',
    height: '100dvh',
    maxHeight: '100dvh',
  });
}

/** Photos full screen, one at a time, opened as a dialog. */
@Component({
  host: {
    '(document:keydown.arrowleft)': 'step(-1)',
    '(document:keydown.arrowright)': 'step(1)',
    '(touchstart)': 'touchStart($event)',
    '(touchend)': 'touchEnd($event)',
  },
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: 'app-photo-viewer',
  styleUrl: './photo-viewer.scss',
  templateUrl: './photo-viewer.html',
})
export class PhotoViewer {
  private readonly data = inject<ViewerData>(MAT_DIALOG_DATA);
  private readonly index = signal(this.data.index);
  private touch: Touch | null = null;

  protected readonly several = this.data.photos.length > 1;
  protected readonly first = computed(() => this.index() === 0);
  protected readonly last = computed(() => this.index() === this.data.photos.length - 1);
  protected readonly photo = computed(() => this.data.photos[this.index()]);
  protected readonly alt = photoAlt;
  protected readonly srcset = photoSrcset;

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }

  protected step(by: number): void {
    this.index.update((index) => Math.min(Math.max(index + by, 0), this.data.photos.length - 1));
  }

  protected touchStart(event: TouchEvent): void {
    // Two fingers zoom in; that is not a swipe.
    this.touch = event.touches.length === 1 ? event.touches[0] : null;
  }

  protected touchEnd(event: TouchEvent): void {
    const start = this.touch;
    this.touch = null;
    // While zoomed in, a finger moves around the photo.
    if (!start || (window.visualViewport?.scale ?? 1) > 1) {
      return;
    }
    const x = event.changedTouches[0].clientX - start.clientX;
    const y = event.changedTouches[0].clientY - start.clientY;
    if (Math.abs(x) >= SWIPE_DISTANCE && Math.abs(x) > Math.abs(y)) {
      this.step(x < 0 ? 1 : -1);
    }
  }
}
