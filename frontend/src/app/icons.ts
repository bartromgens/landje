import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';

/**
 * The icons of the site, used as <mat-icon svgIcon="name">. These are the shapes of Material Symbols
 * Outlined at 24 px, by Google, under the Apache License 2.0:
 * https://github.com/google/material-design-icons
 */
const ICONS = {
  arrow_forward: 'M16.175 13H4v-2h12.175l-5.6-5.6L12 4l8 8l-8 8l-1.425-1.4z',
  chevron_left: 'm14 18l-6-6l6-6l1.4 1.4l-4.6 4.6l4.6 4.6z',
  chevron_right: 'M12.6 12L8 7.4L9.4 6l6 6l-6 6L8 16.6z',
  close:
    'M6.4 19L5 17.6l5.6-5.6L5 6.4L6.4 5l5.6 5.6L17.6 5L19 6.4L13.4 12l5.6 5.6l-1.4 1.4l-5.6-5.6z',
  menu: 'M3 18v-2h18v2zm0-5v-2h18v2zm0-5V6h18v2z',
};

export function provideIcons(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const registry = inject(MatIconRegistry);
    const sanitizer = inject(DomSanitizer);
    for (const [name, path] of Object.entries(ICONS)) {
      const svg = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="${path}"/></svg>`;
      // Safe: the text is made from the constants above only.
      registry.addSvgIconLiteral(name, sanitizer.bypassSecurityTrustHtml(svg));
    }
  });
}
