import { parsePageText } from './page-text';

describe('parsePageText', () => {
  it('reads the heading and the paragraphs, and what comes below the line', () => {
    expect(parsePageText('## Kop\n\nEen\nregel.\n\nTwee.\n\n---\n\nLater.')).toEqual({
      title: 'Kop',
      paragraphs: ['Een regel.', 'Twee.'],
      after: ['Later.'],
    });
  });

  it('makes links, and shows other HTML as text', () => {
    const [paragraph] = parsePageText(
      '[w](/plan/water) [x](https://example.org) [y](javascript:alert) <b>"&',
    ).paragraphs;

    expect(paragraph).toBe(
      '<a href="/plan/water">w</a> <a href="https://example.org">x</a> [y](javascript:alert) ' +
        '&lt;b&gt;&quot;&amp;',
    );
  });

  it('leaves out open questions', () => {
    expect(parsePageText('Voor.\n\n[BART: klopt dit?]').paragraphs).toEqual(['Voor.']);
  });
});
