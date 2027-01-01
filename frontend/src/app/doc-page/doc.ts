import { Marked, Token, Tokens } from 'marked';

/** A heading, or the HTML between two headings. */
export type Block =
  { kind: 'heading'; depth: number; id: string; text: string } | { kind: 'html'; html: string };

export interface Doc {
  title: string;
  blocks: Block[];
}

const marked = new Marked({
  // The documents start with lines such as "**Locatie:** …", which belong on lines of their own.
  breaks: true,
  renderer: {
    // Wide tables scroll sideways on a phone, instead of the whole page.
    table(token) {
      const row = (cells: Tokens.TableCell[]) =>
        `<tr>${cells.map((cell) => this.tablecell(cell)).join('')}</tr>`;
      return (
        `<div class="table" tabindex="0" role="region" aria-label="Tabel"><table>` +
        `<thead>${row(token.header)}</thead><tbody>${token.rows.map(row).join('')}</tbody>` +
        `</table></div>`
      );
    },
    // The documents link to each other by file name; on the site each has its own page.
    link({ href, tokens }) {
      const path = href.replace(/^(\w+)\.md(?=#|$)/, '/plan/$1');
      return `<a href="${encodeURI(path)}">${this.parser.parseInline(tokens)}</a>`;
    },
  },
});

/**
 * Reads a document from `docs/`. Headings are kept apart, because Angular removes `id` from
 * HTML it did not write itself, and the table of contents needs those.
 */
export function parseDoc(markdown: string): Doc {
  const doc: Doc = { title: '', blocks: [] };
  const ids = new Set<string>();
  let between: Token[] = [];
  const flush = () => {
    if (between.length) {
      doc.blocks.push({ kind: 'html', html: marked.parser(between) });
      between = [];
    }
  };
  for (const token of marked.lexer(markdown)) {
    if (token.type === 'heading') {
      const { depth, text } = token as Tokens.Heading;
      if (depth === 1) {
        doc.title = text;
        continue;
      }
      flush();
      doc.blocks.push({ kind: 'heading', depth, id: uniqueId(text, ids), text });
    } else if (token.type !== 'space' && !isOpenQuestion(token)) {
      between.push(token);
    }
  }
  flush();
  return doc;
}

/** Questions to the owner, written as a paragraph `[BART: …]`, are not for visitors. */
function isOpenQuestion(token: Token): boolean {
  return token.type === 'paragraph' && token.raw.startsWith('[BART:');
}

/** The id of a heading, made as GitHub does, so that a link to it works in both places. */
function uniqueId(text: string, used: Set<string>): string {
  const slug = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 _-]/g, '')
    .replace(/ /g, '-');
  let id = slug;
  for (let n = 2; used.has(id); n++) {
    id = `${slug}-${n}`;
  }
  used.add(id);
  return id;
}
