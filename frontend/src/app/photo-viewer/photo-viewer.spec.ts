import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { testPhoto, testProviders } from '../testing';
import { PhotoViewer } from './photo-viewer';

describe('PhotoViewer', () => {
  let fixture: ComponentFixture<PhotoViewer>;
  let element: HTMLElement;

  async function show(ids: string[], index: number): Promise<void> {
    TestBed.configureTestingModule({
      imports: [PhotoViewer],
      providers: [
        ...testProviders,
        { provide: MAT_DIALOG_DATA, useValue: { photos: ids.map((id) => testPhoto(id)), index } },
      ],
    });
    fixture = TestBed.createComponent(PhotoViewer);
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  }

  const caption = () => element.querySelector('p')?.textContent;
  const button = (label: string) =>
    element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

  async function swipe(x: number, y = 0, fingers = 1): Promise<void> {
    const start = Object.assign(new Event('touchstart'), {
      touches: Array.from({ length: fingers }, () => ({ clientX: 200, clientY: 200 })),
    });
    const end = Object.assign(new Event('touchend'), {
      changedTouches: [{ clientX: 200 + x, clientY: 200 + y }],
    });
    element.dispatchEvent(start);
    element.dispatchEvent(end);
    await fixture.whenStable();
  }

  it('shows a single photo with its caption and a close button', async () => {
    await show(['a'], 0);
    expect(element.querySelector('img')?.getAttribute('src')).toBe('/content/photos/a-960.webp');
    expect(caption()).toBe('Bijschrift a');
    expect(button('Sluiten')).not.toBeNull();
    expect(button('Volgende foto')).toBeNull();
  });

  it('goes through the photos with the buttons and stops at the ends', async () => {
    await show(['a', 'b'], 0);
    button('Vorige foto')?.click();
    await fixture.whenStable();
    expect(caption()).toBe('Bijschrift a');
    button('Volgende foto')?.click();
    await fixture.whenStable();
    expect(caption()).toBe('Bijschrift b');
    expect(button('Volgende foto')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('goes through the photos with the arrow keys', async () => {
    await show(['a', 'b', 'c'], 1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(caption()).toBe('Bijschrift c');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();
    expect(caption()).toBe('Bijschrift b');
  });

  it('goes through the photos by swiping sideways only', async () => {
    await show(['a', 'b', 'c'], 1);
    await swipe(-20);
    await swipe(-60, 200);
    await swipe(-200, 0, 2);
    expect(caption()).toBe('Bijschrift b');
    await swipe(-120);
    expect(caption()).toBe('Bijschrift c');
    await swipe(120);
    expect(caption()).toBe('Bijschrift b');
  });
});
