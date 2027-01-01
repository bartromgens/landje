import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { provideIcons } from './icons';

describe('provideIcons', () => {
  it.each(['menu', 'close', 'chevron_left', 'chevron_right', 'arrow_forward'])(
    'registers %s as an SVG in the colour of the text',
    async (name) => {
      TestBed.configureTestingModule({ providers: [provideIcons()] });
      const svg = await firstValueFrom(TestBed.inject(MatIconRegistry).getNamedSvgIcon(name));
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(svg.querySelector('path')?.getAttribute('fill')).toBe('currentColor');
    },
  );
});
