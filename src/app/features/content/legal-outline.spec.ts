import { legalOutline } from './legal-outline';

describe('legalOutline', () => {
  it('splits on ## headings, keeps the text before them and numbers headings that lack a number', () => {
    const { preamble, sections } = legalOutline(
      'Intro line.\n\n## Who we are\nWe are.\n\n### Detail\nMore.\n## 2. Prices ##\n| a | b |\n',
    );

    expect(preamble).toBe('Intro line.\n\n');
    expect(sections).toEqual([
      { id: 'sec-1', title: '1. Who we are', body: 'We are.\n\n### Detail\nMore.\n' },
      { id: 'sec-2', title: '2. Prices', body: '| a | b |\n' },
    ]);
  });

  it('returns the whole text as preamble when there are no sections', () => {
    expect(legalOutline('Just text.')).toEqual({ preamble: 'Just text.', sections: [] });
  });
});
