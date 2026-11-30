import type { BlogPost } from '../cms/cms-models';
import {
  type BlogCard,
  blogCards,
  blogFront,
  blogPostPath,
  blogSectionPath,
  readingMinutes,
} from './blog';

const card = (slug: string, extra: Partial<BlogCard> = {}): BlogCard => ({
  slug,
  title: slug,
  excerpt: '',
  publishedAt: '2026-11-01',
  cover: '/c.jpg',
  featured: false,
  highlight: '',
  readingMinutes: 1,
  ...extra,
});
const inSection = (slug: string) => ({ section: { slug, title: slug } });

describe('blog catalog', () => {
  it('builds paths and reading time', () => {
    expect(blogPostPath('dunas')).toBe('/blog/dunas');
    expect(blogSectionPath('travel-tips')).toBe('/blog/section/travel-tips');
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes('word '.repeat(450))).toBe(3);
  });

  it('localizes posts, names their section and skips posts with no text', () => {
    const post = (slug: string, title: string): BlogPost => ({
      slug,
      publishedDate: '2026-11-01',
      featured: false,
      section: 'travel-tips',
      tours: [],
      i18n: {
        es: {
          title,
          excerpt: '',
          content: '',
          seoDescription: '',
          coverCaption: '',
          highlight: '',
          authorRole: '',
        },
      },
    });
    const cards = blogCards(
      [post('a', 'Hola'), post('b', '')],
      [{ slug: 'travel-tips', order: 1, i18n: { es: { title: 'Consejos de viaje', description: '' } } }],
      'es',
      '/fallback.jpg',
    );

    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      title: 'Hola',
      section: { slug: 'travel-tips', title: 'Consejos de viaje' },
      cover: '/fallback.jpg',
    });
  });

  it('leads with the newest featured story and never repeats a story', () => {
    const cards = [
      card('new'),
      card('eat-1', inSection('where-to-eat')),
      card('feature', { featured: true }),
      card('fact', inSection('fun-facts')),
      card('old-1'),
      card('old-2'),
      card('old-3'),
    ];
    const front = blogFront(cards, '2026-11-30');

    expect(front.lead?.slug).toBe('feature');
    expect(front.eat.map((c) => c.slug)).toEqual(['eat-1']);
    expect(front.latest.map((c) => c.slug)).toEqual(['new', 'old-1', 'old-2']);
    expect(front.recommended.map((c) => c.slug)).toEqual(['old-3']);
    expect(front.facts.map((c) => c.slug)).toEqual(['fact']);
  });

  it('falls back to the newest story and keeps only upcoming events, soonest first', () => {
    const front = blogFront(
      [
        card('story'),
        card('past', { ...inSection('events'), eventDate: '2026-11-01' }),
        card('later', { ...inSection('events'), eventDate: '2027-03-01' }),
        card('soon', { ...inSection('events'), eventDate: '2026-12-12' }),
        card('flash', inSection('news')),
      ],
      '2026-11-30',
    );

    expect(front.lead?.slug).toBe('story');
    expect(front.events.map((c) => c.slug)).toEqual(['soon', 'later']);
    expect(front.ticker.map((c) => c.slug)).toEqual(['flash']);
  });
});
