import { Component, inject } from '@angular/core';
import { PhotoGrid } from '../photo-grid/photo-grid';
import { largestImage, Photo, photoAlt, Photos, photoSrcset, photoUrl } from '../photos';

@Component({
  imports: [PhotoGrid],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  protected readonly photos = inject(Photos);
  protected readonly alt = photoAlt;
  protected readonly srcset = photoSrcset;

  protected src(photo: Photo): string {
    return photoUrl(largestImage(photo));
  }
}
