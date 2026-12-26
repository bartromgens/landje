import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { photoAlt, photoSrcset, Photos } from './photos';
import { testPhoto, testProviders } from './testing';

describe('Photos', () => {
  let photos: Photos;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: testProviders });
    photos = TestBed.inject(Photos);
  });

  it('gives the overview, and the highlights in their chosen order', () => {
    TestBed.inject(HttpTestingController)
      .expectOne('/content/photos.json')
      .flush({
        photos: [testPhoto('a'), testPhoto('b'), testPhoto('c')],
        home: { overview: 'b', highlights: ['c', 'a', 'gone'] },
      });
    expect(photos.overview()?.id).toBe('b');
    expect(photos.highlights().map((photo) => photo.id)).toEqual(['c', 'a']);
    expect(photos.failed()).toBe(false);
  });

  it('is empty when the photos cannot be loaded', () => {
    TestBed.inject(HttpTestingController)
      .expectOne('/content/photos.json')
      .flush(null, { status: 500, statusText: 'Server Error' });
    expect(photos.overview()).toBeUndefined();
    expect(photos.highlights()).toEqual([]);
    expect(photos.failed()).toBe(true);
  });

  it('describes a photo by its alt text, or else its caption', () => {
    expect(photoAlt({ ...testPhoto('a'), alt: 'Alt', caption: 'Bijschrift' })).toBe('Alt');
    expect(photoAlt({ ...testPhoto('a'), alt: '', caption: 'Bijschrift' })).toBe('Bijschrift');
  });

  it('lists every size for the browser to choose from', () => {
    expect(photoSrcset(testPhoto('a'))).toBe(
      '/content/photos/a-480.webp 480w, /content/photos/a-960.webp 960w',
    );
  });
});
