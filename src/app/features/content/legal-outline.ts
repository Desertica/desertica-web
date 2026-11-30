export type LegalSection = { id: string; title: string; body: string };

/**
 * Splits a legal document's Markdown on its `##` headings so the page can build the index and give each section
 * an anchor (the sanitizer drops `id` from `[innerHTML]`). Headings the backoffice did not number get "N.".
 */
export function legalOutline(markdown: string): { preamble: string; sections: LegalSection[] } {
  const [preamble, ...parts] = markdown.split(/^##[ \t]+/m);
  const sections = parts.map((part, index) => {
    const newline = part.indexOf('\n');
    const heading = (newline < 0 ? part : part.slice(0, newline)).replace(/\s*#*\s*$/, '').trim();
    return {
      id: `sec-${index + 1}`,
      title: /^\d+[.)]?\s/.test(heading) ? heading : `${index + 1}. ${heading}`,
      body: newline < 0 ? '' : part.slice(newline + 1),
    };
  });
  return { preamble: preamble ?? '', sections };
}
