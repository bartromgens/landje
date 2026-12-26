import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { testPhoto, testProviders } from '../testing';
import { PhotoViewer } from './photo-viewer';

describe('PhotoViewer', () => {
  it('shows the photo with its caption and a close button', async () => {
    TestBed.configureTestingModule({
      imports: [PhotoViewer],
      providers: [...testProviders, { provide: MAT_DIALOG_DATA, useValue: testPhoto('a') }],
    });
    const fixture = TestBed.createComponent(PhotoViewer);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('img')?.getAttribute('src')).toBe('/content/photos/a-960.webp');
    expect(element.querySelector('p')?.textContent).toBe('Bijschrift a');
    expect(element.querySelector('button')?.getAttribute('aria-label')).toBe('Sluiten');
  });
});
