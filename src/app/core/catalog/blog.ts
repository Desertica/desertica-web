import type { BlogPost, BlogPractical, BlogSection } from '../cms/cms-models';
import type { AppLocale } from '../i18n/catalogs';

export const BLOG_PATH = '/blog';

/** Local hero of the "coming soon" banner until there are posts. */
export const BLOG_HERO_IMAGE = '/about/sand-poster.jpg';

/** Section slugs that get their own block on the front page (fixed in the CMS seed). */
export const BLOG_BLOCKS = {
  facts: 'fun-facts',
  eat: 'where-to-eat',
  events: 'events',
  news: 'news',
} as const;

const WORDS_PER_MINUTE = 200;

/** One post, in one language, ready for a card or the article page. */
export type BlogCard = {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  eventDate?: string;
  section?: { slug: string; title: string };
  cover: string;
  featured: boolean;
  highlight: string;
  practical?: BlogPractical;
  readingMinutes: number;
};

export type BlogFront = {
  lead?: BlogCard;
  recommended: readonly BlogCard[];
  latest: readonly BlogCard[];
  ticker: readonly BlogCard[];
  facts: readonly BlogCard[];
  eat: readonly BlogCard[];
  events: readonly BlogCard[];
};

export function blogPostPath(slug: string): string {
  return `${BLOG_PATH}/${slug}`;
}

export function blogSectionPath(slug: string): string {
  return `${BLOG_PATH}/section/${slug}`;
}

export function readingMinutes(markdown: string): number {
  const words = markdown.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/** Posts without a version in `locale` (nor English) are left out. */
export function blogCards(
  posts: readonly BlogPost[],
  sections: readonly BlogSection[],
  locale: AppLocale,
  fallbackCover: string,
): BlogCard[] {
  return posts.flatMap((post): BlogCard[] => {
    const fields = post.i18n[locale] ?? post.i18n.en;
    if (!fields?.title) {
      return [];
    }

    const section = sections.find((item) => item.slug === post.section);
    const sectionTitle = section ? (section.i18n[locale] ?? section.i18n.en)?.title : undefined;
    return [
      {
        slug: post.slug,
        title: fields.title,
        excerpt: fields.excerpt,
        publishedAt: post.publishedDate,
        eventDate: post.eventDate,
        section:
          post.section && sectionTitle ? { slug: post.section, title: sectionTitle } : undefined,
        cover: post.cover ?? fallbackCover,
        featured: post.featured,
        highlight: fields.highlight,
        practical: fields.practical,
        readingMinutes: readingMinutes(fields.content),
      },
    ];
  });
}

/**
 * Lays out the front page like a newspaper: the newest featured story leads (or the newest one), then the latest three,
 * then one block per special section. A story is shown once; fun facts and events only appear in their own block.
 * `today` is an ISO date: events before it are gone from the agenda. Cards come newest first.
 */
export function blogFront(cards: readonly BlogCard[], today: string): BlogFront {
  const inSection = (slug: string) => cards.filter((card) => card.section?.slug === slug);
  const regular = cards.filter(
    (card) => card.section?.slug !== BLOG_BLOCKS.facts && card.section?.slug !== BLOG_BLOCKS.events,
  );
  const lead = regular.find((card) => card.featured) ?? regular[0];
  const eat = inSection(BLOG_BLOCKS.eat)
    .filter((card) => card !== lead)
    .slice(0, 4);
  const used = new Set<BlogCard | undefined>([lead, ...eat]);
  const latest = regular.filter((card) => !used.has(card)).slice(0, 3);
  latest.forEach((card) => used.add(card));
  const rest = regular.filter((card) => !used.has(card));
  const recommended = [
    ...rest.filter((card) => card.featured),
    ...rest.filter((card) => !card.featured),
  ].slice(0, 5);

  return {
    lead,
    recommended,
    latest,
    ticker: inSection(BLOG_BLOCKS.news).slice(0, 3),
    facts: inSection(BLOG_BLOCKS.facts).slice(0, 3),
    eat,
    events: inSection(BLOG_BLOCKS.events)
      .filter((card) => !!card.eventDate && card.eventDate >= today)
      .sort((a, b) => a.eventDate!.localeCompare(b.eventDate!))
      .slice(0, 3),
  };
}

/** Formats a CMS date (`2026-11-30`, a day with no time) without shifting it to the viewer's time zone. */
export function formatBlogDay(
  iso: string | undefined,
  locale: AppLocale,
  options: Intl.DateTimeFormatOptions,
): string {
  if (!iso) {
    return '';
  }

  const date = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).format(date);
}
