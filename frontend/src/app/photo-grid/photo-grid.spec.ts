import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { PhotoViewer } from '../photo-viewer/photo-viewer';
import { testPhoto, testProviders } from '../testing';
import { PhotoGrid } from './photo-grid';

describe('PhotoGrid', () => {
  it('shows the photos and opens the one that is tapped', async () => {
    TestBed.configureTestingModule({ imports: [PhotoGrid], providers: testProviders });
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(null!);
    const photos = [testPhoto('a'), { ...testPhoto('b'), alt: 'Paarse bloemen' }];
    const fixture = TestBed.createComponent(PhotoGrid);
    fixture.componentRef.setInput('photos', photos);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const alts = Array.from(element.querySelectorAll('img'), (img) => img.getAttribute('alt'));
    expect(alts).toEqual(['Bijschrift a', 'Paarse bloemen']);

    element.querySelectorAll('button')[1].click();
    expect(open).toHaveBeenCalledWith(
      PhotoViewer,
      expect.objectContaining({ data: { photos, index: 1 } }),
    );
  });
});
