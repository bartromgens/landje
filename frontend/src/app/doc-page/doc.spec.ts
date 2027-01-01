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

/** Whether `href` on the page `from` leads to a page or a heading that does not exist. */
function isDead(documents: Record<string, string>, from: string, href: string): boolean {
  const [path, fragment] = href.split('#');
  const target = path || from;
  if (!routes.some((route) => `/${route.path}` === target)) {
    return true;
  }
  const blocks = target in documents ? parseDoc(documents[target]).blocks : [];
  return !!fragment && !blocks.some((block) => block.kind === 'heading' && block.id === fragment);
}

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

  it('finds a link to a page or heading that does not exist', () => {
    const documents = { '/plan/water': '# W\n\n## 4.4 Poelen' };
    expect(isDead(documents, '/plan/water', '/plan/water#44-poelen')).toBe(false);
    expect(isDead(documents, '/plan/bodem', '/plan/water')).toBe(false);
    expect(isDead(documents, '/plan/water', '#44-poelen')).toBe(false);
    expect(isDead(documents, '/plan/water', '/plan/water#4-4-poelen')).toBe(true);
    expect(isDead(documents, '/plan/water', '#sloot')).toBe(true);
    expect(isDead(documents, '/plan/water', '/plan/nergens')).toBe(true);
  });

  it('shows the real documents without open questions or dead links', () => {
    const documents = {
      '/achtergrond': achtergrond,
      '/plan/beheerplan': beheerplan,
      '/plan/bodem': bodem,
      '/plan/water': water,
    };
    for (const [path, markdown] of Object.entries(documents)) {
      expect(parseDoc(markdown).title).not.toBe('');
      const text = html(markdown);
      expect(text).not.toContain('[BART:');
      for (const [, href] of text.matchAll(/href="([^"]*)"/g)) {
        if (!href.startsWith('https://')) {
          expect(isDead(documents, path, href), `${path} links to ${href}`).toBe(false);
        }
      }
    }
  });
});
