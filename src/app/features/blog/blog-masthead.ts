import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { limaDay } from '../../core/booking/format';
import { BLOG_PATH, blogSectionPath, formatBlogDay } from '../../core/catalog/blog';
import { CatalogService } from '../../core/catalog/catalog';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { BrandMark } from '../../core/layout/brand-mark';

/** Magazine header of the blog: today's date in Lima, the hummingbird over the blog's name and the bar of sections that have stories. */
@Component({
  selector: 'app-blog-masthead',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, BrandMark],
  host: { class: 'block pt-6 text-center' },
  template: `
    <p
      class="border-border text-muted-foreground flex flex-wrap justify-center gap-x-4 border-b pb-2 text-xs tracking-widest uppercase sm:justify-between"
    >
      <span>{{ today() }}</span>
      <span>{{ 'blog.place' | translate: i18n.locale() }}</span>
    </p>
    <app-brand-mark [iconOnly]="true" class="mt-4 h-12 sm:h-14" />
    @if (heading()) {
      <h1 class="font-document mt-1 text-4xl text-balance sm:text-6xl">
        {{ 'blog.name' | translate: i18n.locale() }}
      </h1>
    } @else {
      <p class="font-document mt-1 text-3xl sm:text-4xl">
        <a [routerLink]="blogPath" class="focus-visible:underline">{{
          'blog.name' | translate: i18n.locale()
        }}</a>
      </p>
    }
    <nav
      class="border-foreground divide-border mt-4 flex divide-x overflow-x-auto border-t-4 border-b border-double py-2 text-xs font-medium tracking-widest whitespace-nowrap uppercase justify-center-safe"
      [attr.aria-label]="'blog.sections' | translate: i18n.locale()"
    >
      <a
        [routerLink]="blogPath"
        class="hover:text-tierra px-4 focus-visible:underline"
        [class.text-tierra]="!active()"
        [attr.aria-current]="active() ? null : 'page'"
        >{{ 'blog.front' | translate: i18n.locale() }}</a
      >
      @for (section of sections(); track section.slug) {
        <a
          [routerLink]="section.path"
          class="hover:text-tierra px-4 focus-visible:underline"
          [class.text-tierra]="active() === section.slug"
          [attr.aria-current]="active() === section.slug ? 'page' : null"
          >{{ section.title }}</a
        >
      }
    </nav>
  `,
})
export class BlogMasthead {
  /** Slug of the section being shown; empty on the front page. */
  readonly active = input('');
  /** The blog's name is the page's `h1` on the front page only. */
  readonly heading = input(false);

  protected readonly i18n = inject(I18nService);
  private readonly catalog = inject(CatalogService);
  protected readonly blogPath = BLOG_PATH;

  protected readonly today = computed(() => {
    const text = formatBlogDay(limaDay(new Date().toISOString()), this.i18n.locale(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return text.charAt(0).toUpperCase() + text.slice(1);
  });

  protected readonly sections = computed(() => {
    const used = new Set(this.catalog.posts().map((post) => post.section));
    const locale = this.i18n.locale();
    return this.catalog
      .blogSections()
      .filter((section) => used.has(section.slug))
      .map((section) => ({
        slug: section.slug,
        title: (section.i18n[locale] ?? section.i18n.en)?.title ?? section.slug,
        path: blogSectionPath(section.slug),
      }));
  });
}
