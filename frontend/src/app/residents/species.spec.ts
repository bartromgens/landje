import { parseResidents } from './species';

describe('parseResidents', () => {
  it('reads the title, introduction, groups and species', () => {
    const text = parseResidents(`# Wie woont hier

Een keuze
uit de dieren.

## Vlinders

### Argusvlinder

*Lasiommata megera*

![Een vlinder](abc)

Vroeger gewoon.

Nu zeldzaam.

## Libellen
### Lantaarntje
_Ischnura elegans_
`);
    expect(text.title).toBe('Wie woont hier');
    expect(text.introduction).toEqual(['Een keuze uit de dieren.']);
    expect(text.groups.map((group) => [group.id, group.title])).toEqual([
      ['vlinders', 'Vlinders'],
      ['libellen', 'Libellen'],
    ]);
    expect(text.groups[0].species).toEqual([
      {
        name: 'Argusvlinder',
        scientificName: 'Lasiommata megera',
        photo: { description: 'Een vlinder', id: 'abc' },
        paragraphs: ['Vroeger gewoon.', 'Nu zeldzaam.'],
      },
    ]);
    expect(text.groups[1].species[0].name).toBe('Lantaarntje');
  });

  it('finds nothing in a page that is not such a file', () => {
    expect(parseResidents('<!doctype html>\n\n<html></html>')).toEqual({
      title: '',
      introduction: [],
      groups: [],
    });
  });
});
