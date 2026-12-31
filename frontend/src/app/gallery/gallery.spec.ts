import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { PhotoViewer } from '../photo-viewer/photo-viewer';
import { settle, testPhoto, testProviders } from '../testing';
import { Gallery } from './gallery';

describe('Gallery', () => {
  let fixture: ComponentFixture<Gallery>;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Gallery], providers: testProviders });
    fixture = TestBed.createComponent(Gallery);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  function request() {
    return TestBed.inject(HttpTestingController).expectOne('/content/photos.json');
  }

  it('says so when there are no photos yet', async () => {
    expect(element.textContent).not.toContain('nog geen');
    request().flush({ photos: [], home: { overview: null, highlights: [] } });
    await settle(fixture);
    expect(element.textContent).toContain("Er zijn nog geen foto's.");
  });

  it('says so when the photos cannot be loaded', async () => {
    request().flush(null, { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(element.textContent).not.toContain('nog geen');
  });

  it('shows all photos by season, newest first, and opens the whole series', async () => {
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(null!);
    request().flush({
      photos: [
        testPhoto('undated'),
        testPhoto('old', '2024-07-01'),
        testPhoto('early', '2026-05-08'),
        testPhoto('late', '2026-05-08'),
      ],
      home: { overview: null, highlights: [] },
    });
    await settle(fixture);
    const titles = Array.from(element.querySelectorAll('h2'), (title) => title.textContent);
    expect(titles).toEqual(['Lente 2026', 'Zomer 2024', 'Zonder datum']);
    // The style gives each season its own colour.
    expect(element.querySelector('h2')?.dataset['season']).toBe('Lente');

    element.querySelectorAll<HTMLButtonElement>('li button')[2].click();
    const { photos, index } = open.mock.calls[0][1]?.data as {
      photos: { id: string }[];
      index: number;
    };
    expect(open.mock.calls[0][0]).toBe(PhotoViewer);
    expect(photos.map((photo) => photo.id)).toEqual(['late', 'early', 'old', 'undated']);
    expect(index).toBe(2);
  });

  it('leaves out photos that are not in the album, and a season with only those', async () => {
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(null!);
    request().flush({
      photos: [
        testPhoto('shown', '2026-05-08'),
        testPhoto('hidden', '2026-05-09', false),
        testPhoto('only-hidden', '2024-07-01', false),
      ],
      home: { overview: null, highlights: [] },
    });
    await settle(fixture);
    const titles = Array.from(element.querySelectorAll('h2'), (title) => title.textContent);
    expect(titles).toEqual(['Lente 2026']);
    expect(element.querySelectorAll('li button')).toHaveLength(1);

    element.querySelector<HTMLButtonElement>('li button')!.click();
    const { photos } = open.mock.calls[0][1]?.data as { photos: { id: string }[] };
    expect(photos.map((photo) => photo.id)).toEqual(['shown']);
  });
});
