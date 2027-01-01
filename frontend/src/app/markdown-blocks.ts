/** A heading, a photo or a paragraph of a simple Markdown file such as plan.md. */
export interface MarkdownBlock {
  /** The whole block on one line. */
  text: string;
  heading: { depth: number; title: string } | null;
  /** A photo on its own, written as `![description](photo ID)`. */
  photo: { description: string; id: string } | null;
}

/** The blocks of a Markdown file: they are separated by empty lines, and after a heading. */
export function markdownBlocks(markdown: string): MarkdownBlock[] {
  return markdown
    .split(/\n\s*\n|(?<=^#.*)\n/m)
    .map((block) => block.trim().replace(/\s*\n\s*/g, ' '))
    .filter((text) => text && !text.startsWith('[BART:'))
    .map((text) => {
      const heading = /^(#+) (.*)$/.exec(text);
      const photo = /^!\[(.*)\]\((.+)\)$/.exec(text);
      return {
        text,
        heading: heading && { depth: heading[1].length, title: heading[2] },
        photo: photo && { description: photo[1], id: photo[2] },
      };
    });
}
