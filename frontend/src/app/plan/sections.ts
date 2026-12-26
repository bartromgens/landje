export interface Section {
  title: string;
  /** ID of a photo in photos.json. */
  photo: string | null;
  paragraphs: string[];
}

export interface PlanText {
  title: string;
  sections: Section[];
}

/**
 * Reads the simple Markdown of plan.md: a title, sections, paragraphs, and one photo per
 * section written as `![description](photo ID)`. Other Markdown shows as plain text.
 */
export function parsePlan(markdown: string): PlanText {
  const plan: PlanText = { title: '', sections: [] };
  for (const block of markdown.split(/\n\s*\n|(?<=^#.*)\n/m)) {
    const text = block.trim().replace(/\s*\n\s*/g, ' ');
    const section = plan.sections.at(-1);
    const photo = /^!\[.*\]\((.+)\)$/.exec(text);
    if (text.startsWith('## ')) {
      plan.sections.push({ title: text.slice(3), photo: null, paragraphs: [] });
    } else if (text.startsWith('# ')) {
      plan.title = text.slice(2);
    } else if (photo && section) {
      section.photo = photo[1];
    } else if (text) {
      section?.paragraphs.push(text);
    }
  }
  return plan;
}
