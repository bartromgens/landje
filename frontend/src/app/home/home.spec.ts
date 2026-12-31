import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { PhotoViewer } from '../photo-viewer/photo-viewer';
import { settle, testPhoto, testProviders } from '../testing';
import { Home } from './home';

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Home], providers: testProviders });
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  function request() {
    return TestBed.inject(HttpTestingController).expectOne('/content/photos.json');
  }

  it('shows the title and text without any photos', async () => {
    request().flush({ photos: [], home: { overview: null, highlights: [] } });
    await settle(fixture);
    expect(element.querySelector('h1')?.textContent).toBe('Landje Beesd');
    expect(element.textContent).toContain('Ik graaf poelen voor kikkers en libellen.');
    expect(element.querySelector('img, ul, [role="alert"]')).toBeNull();
  });

  it('says that part of the land is ruigte that is not mowed', async () => {
    request().flush({ photos: [], home: { overview: null, highlights: [] } });
    await settle(fixture);
    const text = (element.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain(
      'Een stuk bloemrijk grasland, ruigte en een populierenbos in de Polder over den Graaf, waar de natuur de ruimte krijgt.',
    );
    expect(text).toContain(
      'De hogere delen maai ik met de zeis, steeds een stukje, zodat er altijd iets blijft bloeien en dieren kunnen schuilen. De natte delen laat ik ruig.',
    );
    expect(text).not.toContain('Het grasland maai ik');
  });

  it('says so when the photos cannot be loaded', async () => {
    request().flush(null, { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('shows the overview and highlights, and opens a highlight full screen', async () => {
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(null!);
    const a = { ...testPhoto('a'), alt: 'Paarse bloemen' };
    request().flush({
      photos: [a, testPhoto('b'), testPhoto('c')],
      home: { overview: 'b', highlights: ['c', 'a'] },
    });
    await settle(fixture);
    expect(element.querySelector('[data-testid="overview"]')?.getAttribute('alt')).toBe(
      'Bijschrift b',
    );
    const images = Array.from(element.querySelectorAll('li img'));
    expect(images.map((image) => image.getAttribute('alt'))).toEqual([
      'Bijschrift c',
      'Paarse bloemen',
    ]);

    element.querySelectorAll<HTMLButtonElement>('li button')[1].click();
    expect(open).toHaveBeenCalledWith(
      PhotoViewer,
      expect.objectContaining({
        data: { photos: [expect.objectContaining({ id: 'c' }), a], index: 1 },
      }),
    );
  });
});
