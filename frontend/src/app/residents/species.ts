import { headingId } from '../heading-id';
import { markdownBlocks } from '../markdown-blocks';

export interface Species {
  name: string;
  scientificName: string;
  photo: { description: string; id: string } | null;
  paragraphs: string[];
}

export interface SpeciesGroup {
  id: string;
  title: string;
  species: Species[];
}

export interface ResidentsText {
  title: string;
  introduction: string[];
  groups: SpeciesGroup[];
}

/**
 * Reads bewoners.md: a `#` title and an introduction, `##` groups and `###` species. Under a
 * species: its scientific name in italics, one photo as `![description](photo ID)` and
 * paragraphs. Other Markdown shows as plain text.
 */
export function parseResidents(markdown: string): ResidentsText {
  const residents: ResidentsText = { title: '', introduction: [], groups: [] };
  const ids = new Set<string>();
  let species: Species | null = null;
  for (const { text, heading, photo } of markdownBlocks(markdown)) {
    const group = residents.groups.at(-1);
    const italics = /^([*_])([^*_]+)\1$/.exec(text);
    if (heading?.depth === 1) {
      residents.title = heading.title;
    } else if (heading?.depth === 2) {
      const id = headingId(heading.title, ids);
      residents.groups.push({ id, title: heading.title, species: [] });
      species = null;
    } else if (heading?.depth === 3 && group) {
      species = { name: heading.title, scientificName: '', photo: null, paragraphs: [] };
      group.species.push(species);
    } else if (species && photo) {
      species.photo ??= photo;
    } else if (species && italics && !species.scientificName) {
      species.scientificName = italics[2];
    } else if (species) {
      species.paragraphs.push(text);
    } else if (residents.title && !group) {
      residents.introduction.push(text);
    }
  }
  return residents;
}
