import { markdownBlocks } from '../markdown-blocks';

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
  for (const { text, heading, photo } of markdownBlocks(markdown)) {
    const section = plan.sections.at(-1);
    if (heading?.depth === 2) {
      plan.sections.push({ title: heading.title, photo: null, paragraphs: [] });
    } else if (heading?.depth === 1) {
      plan.title = heading.title;
    } else if (photo && section) {
      section.photo = photo.id;
    } else {
      section?.paragraphs.push(text);
    }
  }
  return plan;
}
