import achtergrond from '../../../../docs/achtergrond.md' with { loader: 'text' };
import beheerplan from '../../../../docs/beheerplan.md' with { loader: 'text' };
import bodem from '../../../../docs/bodem.md' with { loader: 'text' };
import water from '../../../../docs/water.md' with { loader: 'text' };
import { routes } from '../app.routes';
import { parseDoc } from './doc';

const html = (markdown: string) =>
  parseDoc(markdown)
    .blocks.map((block) => (block.kind === 'html' ? block.html : ''))
    .join('');

describe('parseDoc', () => {
  it('splits a document into headings and text', () => {
    const doc = parseDoc('# Titel\n\nVooraf.\n\n## Eén poel\n\nTekst.\n\n### Diep\n\n## Eén poel');
    expect(doc.title).toBe('Titel');
    expect(doc.blocks).toEqual([
      { kind: 'html', html: '<p>Vooraf.</p>\n' },
      { kind: 'heading', depth: 2, id: 'een-poel', text: 'Eén poel' },
      { kind: 'html', html: '<p>Tekst.</p>\n' },
      { kind: 'heading', depth: 3, id: 'diep', text: 'Diep' },
      { kind: 'heading', depth: 2, id: 'een-poel-2', text: 'Eén poel' },
    ]);
  });

  it('leaves out open questions', () => {
    expect(html('Voor.\n\n[BART: klopt dit?]\n\nNa.')).toBe('<p>Voor.</p>\n<p>Na.</p>\n');
  });

  it('puts tables in a box that scrolls', () => {
    const table = html('| A | B |\n|---|---|\n| 1 | **2** |');
    expect(table).toContain('<div class="table" tabindex="0"');
    expect(table).toContain('<strong>2</strong>');
  });

  it('points links between documents to their pages, and leaves others alone', () => {
    expect(html('[w](water.md)')).toContain('href="/plan/water"');
    expect(html('[x](https://example.org/a.md)')).toContain('href="https://example.org/a.md"');
  });

  it('shows the real documents without open questions or dead links', () => {
    const pages = routes.map((route) => `/${route.path}`);
    for (const markdown of [achtergrond, beheerplan, bodem, water]) {
      expect(parseDoc(markdown).title).not.toBe('');
      const text = html(markdown);
      expect(text).not.toContain('[BART:');
      for (const [, href] of text.matchAll(/href="([^"]*)"/g)) {
        if (!href.startsWith('https://')) {
          expect(pages).toContain(href);
        }
      }
    }
  });
});
