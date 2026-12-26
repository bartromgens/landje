import { parsePlan } from './sections';

describe('parsePlan', () => {
  it('reads the title, sections, photos and paragraphs', () => {
    const markdown = [
      '# Het plan',
      '',
      '## Poelen graven',
      '',
      '![Een poel](abc123)',
      '',
      'Eerste alinea,',
      'op twee regels.',
      '',
      'Tweede alinea.',
      '',
      '## Geduld',
      'Direct onder de kop.',
      '',
    ].join('\n');
    expect(parsePlan(markdown)).toEqual({
      title: 'Het plan',
      sections: [
        {
          title: 'Poelen graven',
          photo: 'abc123',
          paragraphs: ['Eerste alinea, op twee regels.', 'Tweede alinea.'],
        },
        { title: 'Geduld', photo: null, paragraphs: ['Direct onder de kop.'] },
      ],
    });
  });

  it('accepts an empty file', () => {
    expect(parsePlan('')).toEqual({ title: '', sections: [] });
  });
});
