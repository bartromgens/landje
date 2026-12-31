import { Component, inject, input } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { FadeIn } from '../fade-in';
import { PhotoViewer, ViewerData } from '../photo-viewer/photo-viewer';
import { largestImage, Photo, photoAlt, photoSrcset, photoUrl } from '../photos';

/** Square photos with captions. Tapping one opens it full screen. */
@Component({
  imports: [FadeIn],
  selector: 'app-photo-grid',
  styleUrl: './photo-grid.scss',
  templateUrl: './photo-grid.html',
})
export class PhotoGrid {
  readonly photos = input.required<Photo[]>();
  /** The photos to go through in the viewer, when that is more than this grid shows. */
  readonly series = input<Photo[]>();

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
