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

  it('shows squares, or whole photos with their space reserved', async () => {
    TestBed.configureTestingModule({ imports: [PhotoGrid], providers: testProviders });
    const fixture = TestBed.createComponent(PhotoGrid);
    fixture.componentRef.setInput('photos', [testPhoto('a')]);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const image = element.querySelector('img')!;
    expect(element.classList).not.toContain('whole');
    expect(image.getAttribute('sizes')).toContain('260px');

    fixture.componentRef.setInput('whole', true);
    await fixture.whenStable();
    expect(element.classList).toContain('whole');
    expect(image.getAttribute('sizes')).toContain('calc(100vw - 32px)');
    expect(image.getAttribute('width')).toBe('960');
    expect(image.getAttribute('height')).toBe('720');
    expect(image.getAttribute('loading')).toBe('lazy');
  });
});
