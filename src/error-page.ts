import type { AppLocale } from './app/core/i18n/catalogs';

const TEXT = {
  es: {
    title: 'Se nos atascó el buggy',
    body: 'Algo falló de nuestro lado. Vuelve a intentar en un momento.',
    retry: 'Reintentar',
    home: 'Ir al inicio',
  },
  en: {
    title: 'Our buggy got stuck',
    body: 'Something went wrong on our side. Try again in a moment.',
    retry: 'Try again',
    home: 'Go to the home page',
  },
} satisfies Record<AppLocale, Record<string, string>>;

// Lucide "wrench", the same icon set the site uses.
const WRENCH =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/></svg>';

const escapeAttr = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * The 500 page. Plain HTML with inline styles and no Angular, so it still shows when rendering is
 * what broke. Same layout as `StatusPage`; colours copied from the light theme in `styles.css`.
 * `logo` is the hummingbird SVG (read once by the server); the name is always written next to it.
 */
export function errorPage(locale: AppLocale, url: string, logo = ''): string {
  const t = TEXT[locale];
  // Retry the same page, but only a same-site path: `//host` or `/\\host` would leave the site.
  const retry = /^\/(?![/\\])/.test(url) ? url : '/';
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${t.title} | Desértica</title>
<link rel="icon" href="/favicon.ico">
<style>
@font-face{font-family:'Radio Canada';src:url('/fonts/radio-canada-400.woff2') format('woff2');font-weight:400;font-display:swap}
@font-face{font-family:'Radio Canada';src:url('/fonts/radio-canada-500.woff2') format('woff2');font-weight:500;font-display:swap}
*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:flex;align-items:center;justify-content:center;padding:5rem 1rem;text-align:center;background:oklch(0.98 0.006 84.566);color:oklch(0.271 0.014 81.671);font-family:'Radio Canada',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif}
main{max-width:36rem}
header{position:fixed;inset:0 0 auto;height:4rem;display:flex;align-items:center;padding:0 1.5rem;border-bottom:1px solid oklch(0.9 0.016 80)}
header a{height:auto;padding:0;border-radius:0}
header .brand{gap:.75rem;color:inherit;font-size:1rem;font-weight:400;letter-spacing:.3em}
header svg{display:block;height:2rem;width:auto}
.icon{margin:0 auto;display:flex;align-items:center;justify-content:center;width:5rem;height:5rem;border-radius:50%;background:oklch(0.955 0.012 82)}
.icon svg{width:2.5rem;height:2.5rem;stroke-width:1.5}
.label{margin:2rem 0 0;color:oklch(0.53 0.123 37.213);font-size:.75rem;font-weight:500;letter-spacing:.1em;text-transform:uppercase}
h1{margin:.75rem 0 0;font-size:clamp(2.25rem,5vw,3rem);font-weight:500;line-height:1.2;text-wrap:balance}
p.body{margin:1rem 0 0;font-size:1.125rem;color:oklch(0.507 0.017 74.279);text-wrap:balance}
nav{margin-top:2rem;display:flex;flex-wrap:wrap;justify-content:center;gap:.75rem}
a{display:inline-flex;align-items:center;height:2.5rem;padding:0 1.25rem;border-radius:2rem;font-size:.875rem;font-weight:500;text-decoration:none}
.primary{background:oklch(0.502 0.07 125.689);color:oklch(0.98 0.006 84.566)}
.outline{border:1px solid oklch(0.9 0.016 80);color:inherit}
a:focus-visible{outline:3px solid oklch(0.502 0.07 125.689 / .5);outline-offset:2px}
</style>
</head>
<body>
<header><a href="/${locale}" class="brand">${logo}<span>DESÉRTICA</span></a></header>
<main>
<div class="icon" aria-hidden="true">${WRENCH}</div>
<p class="label">Error 500</p>
<h1>${t.title}</h1>
<p class="body">${t.body}</p>
<nav>
<a class="primary" href="${escapeAttr(retry)}">${t.retry}</a>
<a class="outline" href="/${locale}">${t.home}</a>
</nav>
</main>
</body>
</html>`;
}
