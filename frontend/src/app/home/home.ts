import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { PhotoViewer } from '../photo-viewer/photo-viewer';
import { largestImage, Photo, photoAlt, Photos, photoSrcset, photoUrl } from '../photos';

@Component({
  imports: [],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  protected readonly photos = inject(Photos);
  protected readonly alt = photoAlt;
  protected readonly srcset = photoSrcset;
  private readonly dialog = inject(MatDialog);

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }

  protected open(photo: Photo): void {
    this.dialog.open(PhotoViewer, {
      data: photo,
      ariaLabel: photoAlt(photo) || 'Foto',
      panelClass: 'photo-viewer-panel',
      width: '100vw',
      maxWidth: '100vw',
      height: '100dvh',
      maxHeight: '100dvh',
    });
  }
}
