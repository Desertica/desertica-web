import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogService } from '../../core/catalog/catalog';
import { NotFound } from '../not-found/not-found';
import { ContentBody } from '../../core/cms/content-body';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { PricePipe } from '../../core/booking/price-pipe';
import { usePageMeta } from '../../core/seo/page-meta';

@Component({
  selector: 'app-product-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, RouterLink, PricePipe, TranslatePipe, ContentBody, NotFound],
  template: `
    @if (product(); as data) {
      <article class="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <a
          class="text-muted-foreground text-sm underline underline-offset-4"
          routerLink="/products"
          >{{ 'products.back' | translate: i18n.locale() }}</a
        >
        <div class="mt-8 grid gap-8 md:grid-cols-2">
          <div class="flex flex-col gap-3">
            @for (src of data.shown; track src) {
              <div class="relative aspect-square w-full overflow-hidden">
                <img
                  [ngSrc]="src"
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  [alt]="data.title"
                  class="rounded-none object-cover"
                />
              </div>
            }
          </div>
          <div>
            <h1 class="font-heading text-4xl">{{ data.title }}</h1>
            @if (data.price !== undefined) {
              <p class="mt-3 text-xl">
                {{ data.price | price: 'USD' : i18n.locale() }}
              </p>
            }
            @if (data.description) {
              <p class="text-muted-foreground mt-4">{{ data.description }}</p>
            }
            <app-content-body class="mt-6" [markdown]="data.details" />
            <a class="mt-8 inline-block underline underline-offset-4" routerLink="/contact">{{
              'pages.contactTitle' | translate: i18n.locale()
            }}</a>
          </div>
        </div>
      </article>
    } @else {
      <app-not-found />
    }
  `,
})
export class ProductDetail {
  private readonly catalog = inject(CatalogService);
  protected readonly i18n = inject(I18nService);

  readonly slug = input.required<string>();

  protected readonly product = computed(() => {
    const product = this.catalog.product(this.slug());
    const fields = product ? this.catalog.localized(product.i18n, this.i18n.locale()) : undefined;
    if (!product || !fields) {
      return undefined;
    }

    const images = [product.image, ...product.gallery].filter((src): src is string => !!src);
    return {
      price: product.price,
      images,
      shown: images.length ? images : [this.catalog.placeholder()],
      ...fields,
    };
  });

  constructor() {
    usePageMeta(() => {
      const product = this.product();
      return product
        ? {
            title: product.title,
            description: product.description,
            image: product.images[0],
            breadcrumbs: [{ name: this.i18n.t('nav.products'), path: '/products' }],
          }
        : null;
    });
  }
}
