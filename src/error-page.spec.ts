import { errorPage } from './error-page';

describe('errorPage', () => {
  it('speaks the page language and retries the same page without echoing the URL', () => {
    const html = errorPage('es');
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('Se nos atascó el buggy');
    // An empty href reloads the current URL, so nothing the visitor sent is written into the page.
    expect(html).toContain('class="primary" href=""');
    expect(html).toContain('href="/es"');
  });

  it('puts the logo it is given next to the name', () => {
    expect(errorPage('en', '<svg id="logo"></svg>')).toContain('<svg id="logo"></svg>');
    expect(errorPage('en')).toContain('DESÉRTICA');
  });
});
