import { Component, computed, inject, input } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { FadeIn } from '../fade-in';
import { PhotoViewer, ViewerData } from '../photo-viewer/photo-viewer';
import { largestImage, Photo, photoAlt, photoSrcset, photoUrl } from '../photos';

/**
 * Photos with captions, as squares or, with `whole`, large and in their own shape.
 * Tapping one opens it full screen.
 */
@Component({
  host: { '[class.whole]': 'whole()' },
  imports: [FadeIn],
  selector: 'app-photo-grid',
  styleUrl: './photo-grid.scss',
  templateUrl: './photo-grid.html',
})
export class PhotoGrid {
  readonly photos = input.required<Photo[]>();
  /** The photos to go through in the viewer, when that is more than this grid shows. */
  readonly series = input<Photo[]>();
  readonly whole = input(false);

  /** How wide a photo is on the screen; follows the columns in the style sheet. */
  protected readonly sizes = computed(() =>
    this.whole()
      ? '(min-width: 1032px) 492px, (min-width: 600px) calc(50vw - 24px), calc(100vw - 32px)'
      : '(min-width: 1100px) 260px, (min-width: 600px) 33vw, 50vw',
  );
  protected readonly largest = largestImage;
  protected readonly alt = photoAlt;
  protected readonly srcset = photoSrcset;
  private readonly dialog = inject(MatDialog);

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }

  protected open(photo: Photo): void {
    const photos = this.series() ?? this.photos();
    this.dialog.open<PhotoViewer, ViewerData>(PhotoViewer, {
      data: { photos, index: photos.indexOf(photo) },
      ariaLabel: 'Foto bekijken',
      panelClass: 'photo-viewer-panel',
      width: '100vw',
      maxWidth: '100vw',
      height: '100dvh',
      maxHeight: '100dvh',
    });
  }
}
