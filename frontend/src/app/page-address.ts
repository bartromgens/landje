import { DOCUMENT } from '@angular/common';
import { inject, Service } from '@angular/core';

/** The same as `og:url` in index.html. */
export const SITE = 'https://landjebeesd.nl';
/** Pages that exist, but are not for search engines. The same as in backend/api/views.py. */
const PRIVATE_PAGES = ['/login', '/status'];

/**
 * What the head of the page tells search engines: the official address, or `noindex`. The backend
 * sets this in the HTML it serves; this keeps it right when the visitor goes to another page.
 */
@Service()
export class PageAddress {
  private readonly document = inject(DOCUMENT);

  /** For the page at `url`, which may have a query string or a heading. */
  show(url: string): void {
    const path = url.split(/[?#;]/)[0].replace(/\/+$/, '') || '/';
    if (PRIVATE_PAGES.includes(path)) {
      this.hide();
      return;
    }
    this.document.querySelector('meta[name="robots"]')?.remove();
    let link = this.document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.append(link);
    }
    // A group on "Wie woont hier" is part of that page (backend/api/link_previews.py).
    link.setAttribute('href', SITE + path.replace(/^\/bewoners\/.*/, '/bewoners'));
  }

  /** For a page that search engines must leave out. */
  hide(): void {
    this.document.querySelector('link[rel="canonical"]')?.remove();
    let robots = this.document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = this.document.createElement('meta');
      robots.setAttribute('name', 'robots');
      this.document.head.append(robots);
    }
    robots.setAttribute('content', 'noindex');
  }
}
