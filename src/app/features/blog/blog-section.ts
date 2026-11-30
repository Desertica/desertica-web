import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { BLOG_PATH, blogCards } from '../../core/catalog/blog';
import { CatalogService } from '../../core/catalog/catalog';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { usePageMeta } from '../../core/seo/page-meta';
import { NotFound } from '../not-found/not-found';
import { BlogCardView } from './blog-card';
import { BlogMasthead } from './blog-masthead';

/** All the stories of one section, newest first. */
@Component({
  selector: 'app-blog-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, BlogCardView, BlogMasthead, NotFound],
  template: `
    @if (section(); as data) {
      <div class="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <app-blog-masthead [active]="slug()" />
        <header class="py-8 text-center">
          <h1 class="font-document text-4xl text-balance sm:text-5xl">{{ data.title }}</h1>
          @if (data.description) {
            <p class="text-muted-foreground mx-auto mt-2 max-w-xl text-lg">
              {{ data.description }}
            </p>
          }
        </header>
        @if (cards().length) {
          <div class="grid gap-4 md:grid-cols-3 md:gap-6 md:gap-y-10">
            @for (item of cards(); track item.slug) {
              <app-blog-card [card]="item" />
            }
          </div>
        } @else {
          <p class="text-muted-foreground text-center">
            {{ 'blog.sectionEmpty' | translate: i18n.locale() }}
          </p>
        }
      </div>
    } @else {
      <app-not-found />
    }
  `,
})
export class BlogSectionPage {
  readonly slug = input.required<string>();

  protected readonly i18n = inject(I18nService);
  private readonly catalog = inject(CatalogService);

  protected readonly section = computed(() => {
    const section = this.catalog.blogSections().find((item) => item.slug === this.slug());
    return section ? (section.i18n[this.i18n.locale()] ?? section.i18n.en) : undefined;
  });
  // shortcut: every story of the section on one page; add pagination when a section passes ~40 stories.
  protected readonly cards = computed(() =>
    blogCards(
      this.catalog.posts(),
      this.catalog.blogSections(),
      this.i18n.locale(),
      this.catalog.placeholder(),
    ).filter((card) => card.section?.slug === this.slug()),
  );

  constructor() {
    usePageMeta(() => {
      const section = this.section();
      return section
        ? {
            title: section.title,
            description: section.description || this.i18n.t('blog.tagline'),
            image: this.cards()[0]?.cover,
            noindex: !this.cards().length,
            breadcrumbs: [{ name: this.i18n.t('blog.name'), path: BLOG_PATH }],
          }
        : null;
    });
  }
}
