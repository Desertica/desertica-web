import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { BLOG_PATH, blogCards, blogSectionPath, formatBlogDay } from '../../core/catalog/blog';
import { CatalogService } from '../../core/catalog/catalog';
import { TourPrices } from '../../core/catalog/tour-prices';
import { tourPath } from '../../core/catalog/tours';
import { ContentBody } from '../../core/cms/content-body';
import { CurrencyService } from '../../core/currency/currency';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { blogPostingLd } from '../../core/seo/json-ld';
import { usePageMeta } from '../../core/seo/page-meta';
import { SeoService } from '../../core/seo/seo';
import { absoluteUrl, localizedUrl } from '../../core/seo/seo-urls';
import { snippet } from '../../core/seo/snippet';
import { NotFound } from '../not-found/not-found';
import { BlogCardView } from './blog-card';

@Component({
  selector: 'app-blog-post',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgOptimizedImage,
    RouterLink,
    HlmButton,
    TranslatePipe,
    ContentBody,
    NotFound,
    BlogCardView,
  ],
  template: `
    @if (post(); as data) {
      <article class="pb-12">
        <header class="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
          @if (data.section) {
            <a class="eyebrow focus-visible:underline" [routerLink]="data.section.path">{{
              data.section.title
            }}</a>
          } @else {
            <a
              class="text-muted-foreground text-sm underline underline-offset-4"
              [routerLink]="blogPath"
              >{{ 'blog.back' | translate: i18n.locale() }}</a
            >
          }
          <h1 class="font-document mt-2 text-4xl text-balance sm:text-5xl">{{ data.title }}</h1>
          @if (data.excerpt) {
            <p class="text-muted-foreground mt-3 text-lg">{{ data.excerpt }}</p>
          }
          <div class="border-border mt-6 flex items-center gap-3 border-y py-4">
            @if (data.author?.photo; as photo) {
              <img
                [ngSrc]="photo"
                width="80"
                height="80"
                alt=""
                class="size-10 shrink-0 rounded-full object-cover"
              />
            }
            <div class="text-sm">
              @if (data.author; as author) {
                <p class="font-medium">{{ author.name }}</p>
              }
              <p class="text-muted-foreground">
                @if (data.authorRole) {
                  {{ data.authorRole }}<span aria-hidden="true"> · </span>
                }
                <time [attr.datetime]="data.publishedDate">{{ data.day }}</time>
                <span aria-hidden="true"> · </span>{{ data.minutes }}
                {{ 'blog.minutes' | translate: i18n.locale() }}
              </p>
            </div>
          </div>
        </header>

        <figure class="mx-auto mt-8 max-w-5xl">
          <img
            [ngSrc]="data.cover"
            width="1600"
            height="900"
            priority
            sizes="(min-width: 1024px) 64rem, 100vw"
            [alt]="data.coverCaption || data.title"
            class="aspect-video w-full rounded-none object-cover"
          />
          @if (data.coverCaption) {
            <figcaption class="text-muted-foreground mx-auto mt-2 max-w-3xl px-4 text-sm sm:px-6">
              {{ data.coverCaption }}
            </figcaption>
          }
        </figure>

        <div class="mx-auto max-w-3xl px-4 sm:px-6">
          <app-content-body
            class="content-body--article font-document text-foreground mt-8 text-lg"
            [markdown]="data.content"
          />

          @if (data.practical; as info) {
            <section class="bg-muted mt-8 p-5">
              <h2 class="eyebrow">{{ 'blog.practical' | translate: i18n.locale() }}</h2>
              <dl class="mt-3 grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
                @if (info.place) {
                  <dt class="text-muted-foreground">
                    {{ 'blog.where' | translate: i18n.locale() }}
                  </dt>
                  <dd class="col-span-2">{{ info.place }}</dd>
                }
                @if (info.price) {
                  <dt class="text-muted-foreground">
                    {{ 'blog.price' | translate: i18n.locale() }}
                  </dt>
                  <dd class="col-span-2">{{ info.price }}</dd>
                }
                @if (info.hours) {
                  <dt class="text-muted-foreground">
                    {{ 'blog.hours' | translate: i18n.locale() }}
                  </dt>
                  <dd class="col-span-2">{{ info.hours }}</dd>
                }
                @if (info.howToGet || info.mapUrl) {
                  <dt class="text-muted-foreground">
                    {{ 'blog.howToGet' | translate: i18n.locale() }}
                  </dt>
                  <dd class="col-span-2">
                    {{ info.howToGet }}
                    @if (info.mapUrl) {
                      @if (info.howToGet) {
                        <span aria-hidden="true"> · </span>
                      }
                      <a
                        [href]="info.mapUrl"
                        target="_blank"
                        rel="noopener"
                        class="underline underline-offset-4"
                        >{{ 'blog.map' | translate: i18n.locale() }}</a
                      >
                    }
                  </dd>
                }
              </dl>
            </section>
          }

          @for (tour of tours(); track tour.id) {
            <section class="border-border mt-6 flex items-center gap-4 rounded-3xl border p-4">
              <img
                [ngSrc]="tour.image"
                width="400"
                height="400"
                alt=""
                class="size-24 shrink-0 rounded-none object-cover sm:size-28"
              />
              <div>
                <p class="eyebrow">{{ 'blog.liveIt' | translate: i18n.locale() }}</p>
                <h2 class="font-heading mt-1 text-lg">
                  {{ tour.titleKey | translate: i18n.locale() }}
                </h2>
                @if (tour.price; as price) {
                  <p class="text-muted-foreground text-sm">
                    {{ 'blog.from' | translate: i18n.locale() }}
                    {{
                      (price.currency === 'PEN' ? 'gallery.currencyPen' : 'gallery.currency')
                        | translate: i18n.locale()
                    }}
                    {{ price.amount }}
                  </p>
                }
                <a hlmBtn size="sm" class="mt-2" [routerLink]="tour.path">{{
                  'blog.seeTour' | translate: i18n.locale()
                }}</a>
              </div>
            </section>
          }

          <div class="mt-8 flex flex-wrap items-center gap-2">
            <span class="text-muted-foreground text-sm">{{
              'blog.share' | translate: i18n.locale()
            }}</span>
            <a
              hlmBtn
              variant="outline"
              size="sm"
              [href]="share().whatsapp"
              target="_blank"
              rel="noopener"
              >WhatsApp</a
            >
            <a
              hlmBtn
              variant="outline"
              size="sm"
              [href]="share().facebook"
              target="_blank"
              rel="noopener"
              >Facebook</a
            >
          </div>
        </div>

        @if (related().length) {
          <section class="border-foreground mx-auto mt-12 max-w-6xl border-t px-4 pt-6 sm:px-6">
            <h2 class="font-document mb-4 text-2xl">
              {{ 'blog.keepReading' | translate: i18n.locale() }}
            </h2>
            <div class="grid gap-4 md:grid-cols-3 md:gap-6">
              @for (item of related(); track item.slug) {
                <app-blog-card [card]="item" />
              }
            </div>
          </section>
        }
      </article>
    } @else {
      <app-not-found />
    }
  `,
})
export class BlogPostPage {
  private readonly catalog = inject(CatalogService);
  private readonly seo = inject(SeoService);
  private readonly prices = inject(TourPrices);
  private readonly currency = inject(CurrencyService);
  protected readonly i18n = inject(I18nService);
  protected readonly blogPath = BLOG_PATH;

  readonly slug = input.required<string>();

  private readonly cards = computed(() =>
    blogCards(
      this.catalog.posts(),
      this.catalog.blogSections(),
      this.i18n.locale(),
      this.catalog.placeholder(),
    ),
  );

  protected readonly post = computed(() => {
    const post = this.catalog.post(this.slug());
    const fields = post ? this.catalog.localized(post.i18n, this.i18n.locale()) : undefined;
    const card = this.cards().find((item) => item.slug === this.slug());
    if (!post || !fields || !card) {
      return undefined;
    }

    return {
      ...fields,
      publishedDate: post.publishedDate,
      updatedAt: post.updatedAt,
      author: post.author,
      cover: card.cover,
      minutes: card.readingMinutes,
      day: formatBlogDay(post.publishedDate, this.i18n.locale(), {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      section: card.section
        ? { title: card.section.title, path: blogSectionPath(card.section.slug) }
        : undefined,
      tourSlugs: post.tours,
    };
  });

  protected readonly tours = computed(() =>
    (this.post()?.tourSlugs ?? []).flatMap((slug) => {
      const tour = this.catalog.tourById(slug);
      return tour
        ? [
            {
              id: tour.id,
              titleKey: tour.titleKey,
              image: tour.image,
              path: tourPath(tour.id),
              price: this.prices.priceFor(tour.id, this.currency.currency()),
            },
          ]
        : [];
    }),
  );

  /** Three more from the same section, else the newest ones. */
  protected readonly related = computed(() => {
    const others = this.cards().filter((item) => item.slug !== this.slug());
    const section = this.cards().find((item) => item.slug === this.slug())?.section?.slug;
    const same = others.filter((item) => section && item.section?.slug === section);
    return [...same, ...others.filter((item) => !same.includes(item))].slice(0, 3);
  });

  protected readonly share = computed(() => {
    const post = this.post();
    const url = localizedUrl(this.seo.origin(), `${BLOG_PATH}/${this.slug()}`, this.i18n.locale());
    return {
      whatsapp: `https://wa.me/?text=${encodeURIComponent(`${post?.title ?? ''} ${url}`)}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    };
  });

  constructor() {
    usePageMeta(() => {
      const post = this.post();
      if (!post) {
        return null;
      }

      const origin = this.seo.origin();
      const description = snippet(post.seoDescription || post.excerpt);
      return {
        title: post.title,
        description,
        image: post.cover,
        type: 'article' as const,
        breadcrumbs: [{ name: this.i18n.t('blog.name'), path: BLOG_PATH }],
        jsonLd: origin
          ? [
              blogPostingLd({
                headline: post.title,
                description,
                url: localizedUrl(origin, `${BLOG_PATH}/${this.slug()}`, this.i18n.locale()),
                image: absoluteUrl(origin, post.cover),
                datePublished: post.publishedDate,
                dateModified: post.updatedAt,
                authorName: post.author?.name,
                section: post.section?.title,
                organizationId: `${origin}/#organization`,
                inLanguage: this.i18n.locale(),
              }),
            ]
          : [],
      };
    });
  }
}
