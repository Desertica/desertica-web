import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { limaDay } from '../../core/booking/format';
import {
  BLOG_BLOCKS,
  BLOG_HERO_IMAGE,
  type BlogCard,
  blogCards,
  blogFront,
  blogPostPath,
  blogSectionPath,
  formatBlogDay,
} from '../../core/catalog/blog';
import { CatalogService } from '../../core/catalog/catalog';
import { TOURS_PATH } from '../../core/catalog/tours';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { PhotoCta } from '../../core/layout/photo-cta';
import { StatusPage } from '../../core/layout/status-page';
import { usePageMeta } from '../../core/seo/page-meta';
import { BlogCardView } from './blog-card';
import { BlogMasthead } from './blog-masthead';

@Component({
  selector: 'app-blog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgOptimizedImage,
    RouterLink,
    TranslatePipe,
    HlmBadge,
    HlmButton,
    BlogCardView,
    BlogMasthead,
    PhotoCta,
    StatusPage,
  ],
  templateUrl: './blog.html',
})
export class Blog {
  protected readonly i18n = inject(I18nService);
  private readonly catalog = inject(CatalogService);

  protected readonly heroImage = this.catalog.mediaImage('blog.hero', BLOG_HERO_IMAGE);
  protected readonly cards = computed(() =>
    blogCards(
      this.catalog.posts(),
      this.catalog.blogSections(),
      this.i18n.locale(),
      this.catalog.placeholder(),
    ),
  );
  protected readonly front = computed(() =>
    blogFront(this.cards(), limaDay(new Date().toISOString())),
  );
  protected readonly toursPath = TOURS_PATH;
  protected readonly postPath = blogPostPath;
  protected readonly blocks = BLOG_BLOCKS;

  /** Title and link of a special block, taken from its section as the CMS names it. */
  protected block(cards: readonly BlogCard[]): { title: string; path: string } | null {
    const section = cards[0]?.section;
    return section ? { title: section.title, path: blogSectionPath(section.slug) } : null;
  }

  protected eventDay(card: BlogCard): string {
    return formatBlogDay(card.eventDate, this.i18n.locale(), { day: 'numeric' });
  }

  protected eventMonth(card: BlogCard): string {
    return formatBlogDay(card.eventDate, this.i18n.locale(), { month: 'short' }).replace('.', '');
  }

  protected day(iso: string): string {
    return formatBlogDay(iso, this.i18n.locale(), { day: 'numeric', month: 'short' });
  }

  constructor() {
    usePageMeta(() => ({
      title: this.i18n.t('blog.name'),
      description: this.i18n.t('blog.tagline'),
      image: this.front().lead?.cover ?? this.heroImage,
      breadcrumbs: [],
    }));
  }
}
