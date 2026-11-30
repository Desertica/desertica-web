import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type BlogCard, blogPostPath, formatBlogDay } from '../../core/catalog/blog';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

/**
 * Story card of the blog: photo, section, title, excerpt, date and reading time. On phones it becomes a newspaper row
 * (text left, small square photo right, no excerpt), which takes half the height of a card.
 */
@Component({
  selector: 'app-blog-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, RouterLink, TranslatePipe],
  host: { class: 'block' },
  template: `
    @let item = card();
    <a
      class="group border-border grid grid-cols-3 gap-3 border-b pb-4 focus-visible:underline md:block md:border-b-0 md:pb-0"
      [routerLink]="path()"
    >
      <img
        [ngSrc]="item.cover"
        width="1200"
        height="800"
        sizes="(min-width: 768px) 33vw, 30vw"
        alt=""
        class="order-2 aspect-square w-full rounded-none object-cover md:aspect-[3/2]"
      />
      <div class="col-span-2 md:mt-3">
        @if (item.section) {
          <p class="eyebrow">{{ item.section.title }}</p>
        }
        <h3 class="font-heading mt-1 text-lg text-balance group-hover:underline">
          {{ item.title }}
        </h3>
        @if (item.excerpt) {
          <p class="text-muted-foreground mt-1 line-clamp-2 hidden text-sm md:block">
            {{ item.excerpt }}
          </p>
        }
        <p class="text-muted-foreground mt-1 text-sm">
          <time [attr.datetime]="item.publishedAt">{{ day() }}</time>
          <span aria-hidden="true"> · </span>{{ item.readingMinutes }}
          {{ 'blog.minutes' | translate: i18n.locale() }}
        </p>
      </div>
    </a>
  `,
})
export class BlogCardView {
  readonly card = input.required<BlogCard>();
  protected readonly i18n = inject(I18nService);
  protected readonly path = computed(() => blogPostPath(this.card().slug));
  protected readonly day = computed(() =>
    formatBlogDay(this.card().publishedAt, this.i18n.locale(), { day: 'numeric', month: 'short' }),
  );
}
