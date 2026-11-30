import { IMAGE_LOADER } from '@angular/common';
import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { mapCms, type RawEntry } from '../../core/cms/cms-mapper';
import { remoteImageLoader } from '../../core/images/remote-image-loader';
import { loadSnapshot } from '../../testing/cms-snapshot';
import { Blog } from './blog';
import { BlogPostPage } from './blog-post';
import { BlogSectionPage } from './blog-section';

const both = (make: (locale: 'en' | 'es') => RawEntry[]) => ({ en: make('en'), es: make('es') });
const post = (slug: string, extra: RawEntry = {}): RawEntry => ({
  slug,
  title: `Story ${slug}`,
  excerpt: `About ${slug}`,
  content: 'Once upon a time in the desert.',
  publishedDate: '2026-11-20',
  ...extra,
});

/** English rows come from DeepL without relations: the page must take them from the Spanish row. */
const snapshot = mapCms(
  {
    destinations: both(() => [
      { slug: 'huacachina', order: 1, title: 'Huacachina', lead: '', allLabel: '' },
    ]),
    tours: both(() => [
      {
        slug: 'dune-buggy',
        order: 1,
        destination: { slug: 'huacachina' },
        title: 'Dune buggy',
        description: '',
      },
    ]),
    blogSections: both((l) => [
      {
        slug: 'where-to-eat',
        order: 2,
        title: l === 'en' ? 'Where to eat' : 'Dónde comer',
        description: 'Food.',
      },
      { slug: 'fun-facts', order: 1, title: l === 'en' ? 'Fun facts' : 'Curiosidades' },
    ]),
    posts: {
      en: [
        post('lead', { featured: true }),
        post('picanteria', {
          practical: { place: 'Ica centre', price: 'S/ 30', hours: '', howToGet: '', mapUrl: '' },
        }),
        post('fact', { highlight: 'S/ 50' }),
      ],
      es: [
        post('lead', {
          featured: true,
          title: 'Historia principal',
          tours: [{ slug: 'dune-buggy' }],
          author: { name: 'Rosa M.', role: 'Guía' },
        }),
        post('picanteria', { section: { slug: 'where-to-eat' } }),
        post('fact', { section: { slug: 'fun-facts' } }),
      ],
    },
  },
  { mediaBase: null, fallbackImage: () => '/img.jpg' },
);

async function render<T>(
  component: Type<T>,
  inputs: Record<string, string> = {},
  withPosts = true,
) {
  await TestBed.configureTestingModule({
    imports: [component],
    providers: [provideRouter([]), { provide: IMAGE_LOADER, useValue: remoteImageLoader }],
  }).compileComponents();
  if (withPosts) {
    await loadSnapshot(TestBed, snapshot);
  }

  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('Blog', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('shows the magazine masthead and a first-issue note when there are no posts', async () => {
    const page = await render(Blog, {}, false);

    expect(page.querySelector('h1')?.textContent?.trim()).toBe('Desértica Chronicles');
    expect(page.textContent).toContain("We're writing the first issue");
    expect(page.querySelector('app-status-page')).toBeNull();
    const link = page.querySelector('a[href="/tours"]');
    expect(link?.textContent?.trim()).toBe('Tours');
    expect(link?.hasAttribute('hlmBtn')).toBe(true);
  });

  it('lays out the front page: masthead, lead story and one block per special section', async () => {
    const page = await render(Blog);

    expect(page.querySelector('h1')?.textContent?.trim()).toBe('Desértica Chronicles');
    expect(page.querySelector('article a[href="/blog/lead"] h2')?.textContent).toContain(
      'Story lead',
    );
    // The section bar lists only sections with stories, in the CMS order.
    const bar = [...page.querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(bar).toEqual(['Front page', 'Fun facts', 'Where to eat']);
    expect(page.textContent).toContain('S/ 50');
    expect(page.querySelector('a[href="/blog/picanteria"]')?.textContent).toContain('Ica centre');
    expect(page.querySelector('a[href="/blog/section/where-to-eat"]')).not.toBeNull();
  });

  it('shows the article with its author, linked tour and related stories', async () => {
    const page = await render(BlogPostPage, { slug: 'lead' });

    expect(page.querySelector('h1')?.textContent?.trim()).toBe('Story lead');
    expect(page.textContent).toContain('Rosa M.');
    expect(page.querySelector('a[href="/tours/dune-buggy"]')).not.toBeNull();
    expect(page.querySelectorAll('app-blog-card')).toHaveLength(2);
  });

  it('lists a section and answers not found for an unknown one', async () => {
    const page = await render(BlogSectionPage, { slug: 'where-to-eat' });
    expect(page.querySelector('h1')?.textContent?.trim()).toBe('Where to eat');
    expect(page.querySelector('a[href="/blog/picanteria"]')).not.toBeNull();
    TestBed.resetTestingModule();

    const missing = await render(BlogSectionPage, { slug: 'nope' });
    expect(missing.querySelector('app-not-found')).not.toBeNull();
  });
});
