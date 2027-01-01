import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { markdownBlocks } from './markdown-blocks';
import { showHeading } from './show-heading';

/** A short text of a page, as HTML per paragraph. */
export interface PageText {
  /** The `##` heading, if the file has one. */
  title: string;
  paragraphs: string[];
  /** The paragraphs below a `---` line, which the page puts further down. */
  after: string[];
}

/** These texts only have links, so the large Markdown library can stay out of the first load. */
function toHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\[([^\]]+)\]\(((?:https:\/\/|\/)[^)\s]*)\)/g, '<a href="$2">$1</a>');
}

/**
 * Reads a text file from public/content/: a `##` heading and paragraphs, which may have links.
 * The backend sends the same files in the HTML (backend/api/page_text.py), so each text has one
 * copy.
 */
export function parsePageText(markdown: string): PageText {
  const result: PageText = { title: '', paragraphs: [], after: [] };
  let part = result.paragraphs;
  for (const { text, heading } of markdownBlocks(markdown)) {
    if (heading) {
      result.title = heading.title;
    } else if (text === '---') {
      part = result.after;
    } else {
      part.push(toHtml(text));
    }
  }
  return result;
}

/**
 * For a click handler on HTML that Angular did not render: scrolls to a section, and opens
 * links to other pages without reloading the site.
 */
export function injectLinkFollower(): (event: MouseEvent) => void {
  const router = inject(Router);
  const document = inject(DOCUMENT);
  return (event) => {
    const href = (event.target as Element).closest('a')?.getAttribute('href');
    // A link with routerLink, such as a pill, has already been handled.
    if (
      !href ||
      event.defaultPrevented ||
      event.button ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    if (href.startsWith('#')) {
      event.preventDefault();
      showHeading(document, href.slice(1));
    } else if (href.startsWith('/')) {
      event.preventDefault();
      void router.navigateByUrl(href);
    }
  };
}
