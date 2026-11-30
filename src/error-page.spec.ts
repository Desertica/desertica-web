import { errorPage } from './error-page';

describe('errorPage', () => {
  it('speaks the page language and retries the same path', () => {
    const html = errorPage('es', '/es/tours?x="1"');
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('Se nos atascó el buggy');
    expect(html).toContain('href="/es/tours?x=&quot;1&quot;"');
    expect(html).toContain('href="/es"');
  });

  it('never links off the site', () => {
    expect(errorPage('en', '//evil.example/x')).toContain('class="primary" href="/"');
    expect(errorPage('en', '/\\evil.example')).toContain('class="primary" href="/"');
  });

  it('puts the logo it is given next to the name', () => {
    expect(errorPage('es', '/', '<svg id="logo"></svg>')).toContain('<svg id="logo"></svg>');
    expect(errorPage('es', '/')).toContain('DESÉRTICA');
  });
});
