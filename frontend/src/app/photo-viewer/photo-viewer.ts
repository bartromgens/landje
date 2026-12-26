import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { largestImage, Photo, photoAlt, photoSrcset, photoUrl } from '../photos';

/** One photo full screen, opened as a dialog. */
@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: 'app-photo-viewer',
  styleUrl: './photo-viewer.scss',
  templateUrl: './photo-viewer.html',
})
export class PhotoViewer {
  protected readonly photo = inject<Photo>(MAT_DIALOG_DATA);
  protected readonly src = photoUrl(largestImage(this.photo));
  protected readonly srcset = photoSrcset(this.photo);
  protected readonly alt = photoAlt(this.photo) || 'Foto';
}
