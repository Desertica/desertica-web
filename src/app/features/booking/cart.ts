import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideMap, lucideTrash2 } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { BookingApi } from '../../core/api/booking-api';
import { BookingFlow, holdErrorKey, type BookingSelection } from '../../core/booking/booking-flow';
import { CartService } from '../../core/booking/cart';
import { RecentTours } from '../../core/catalog/recent-tours';
import { formatMoney, limaDateLine, limaTime } from '../../core/booking/format';
import { CatalogService } from '../../core/catalog/catalog';
import { tourPath } from '../../core/catalog/tours';
import { TourCard } from '../../core/layout/tour-card';
import { Turnstile } from '../../core/forms/turnstile';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { ChangeSelection } from './change-selection';
import { usePageMeta } from '../../core/seo/page-meta';

/**
 * The cart: tours picked on the tour pages. The payment is still one tour at a time (the API pays one
 * booking per checkout), so each item has its own "Reserve" button; with a single item that is the main action.
 */
@Component({
  selector: 'app-cart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, NgOptimizedImage, RouterLink, TranslatePipe, HlmButton, HlmCardImports, TourCard, Turnstile, ChangeSelection],
  providers: [provideIcons({ lucideCheck, lucideMap, lucideTrash2 })],
  template: `
    <section class="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6">
      <h1 class="font-heading text-3xl">{{ 'cart.title' | translate: i18n.locale() }}</h1>

      @if (!cart.ready()) {
        <!-- the saved cart is read after hydration; nothing is shown until then -->
      } @else if (showEmpty()) {
        <!-- Same two columns as a full cart, so the page keeps its shape: a short note where the tours go, the summary on the right. -->
        <div class="grid gap-6 lg:grid-cols-3">
          <div id="cart-empty" hlmCard class="lg:col-span-2">
            <div hlmCardContent class="flex flex-col gap-4 sm:flex-row sm:items-center">
              <span class="bg-tierra/10 text-tierra flex size-12 shrink-0 items-center justify-center rounded-full" aria-hidden="true">
                <ng-icon name="lucideMap" size="1.5rem" />
              </span>
              <div class="flex flex-1 flex-col gap-1">
                <h2 class="font-heading text-xl">{{ 'cart.emptyTitle' | translate: i18n.locale() }}</h2>
                <p class="text-muted-foreground text-sm">{{ 'cart.empty' | translate: i18n.locale() }}</p>
              </div>
              <a hlmBtn routerLink="/tours" class="w-full sm:w-auto">{{ 'cart.browse' | translate: i18n.locale() }}</a>
            </div>
          </div>
          <aside hlmCard class="hidden lg:flex" id="cart-summary-empty">
            <div hlmCardContent class="flex flex-col gap-2">
              <h2 class="font-heading text-lg">{{ 'cart.summary' | translate: i18n.locale() }}</h2>
              <p class="text-muted-foreground text-sm">{{ 'cart.summaryEmpty' | translate: i18n.locale() }}</p>
            </div>
          </aside>
        </div>
        @if (suggestions().tours.length) {
          <h2 class="font-heading mt-6 text-2xl">{{ suggestions().titleKey | translate: i18n.locale() }}</h2>
          <!-- one full row: a swipeable strip on phones, four columns on desktop -->
          <div class="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 lg:pb-0" id="cart-suggestions">
            @for (tour of suggestions().tours; track tour.id) {
              <a class="block w-[72%] shrink-0 snap-start sm:w-[42%] lg:w-auto" [routerLink]="detailPath(tour.id)">
                <app-tour-card [tour]="tour" sizes="(min-width: 1024px) 25vw, (min-width: 640px) 42vw, 72vw" />
              </a>
            }
          </div>
        }
      } @else {
        @if (error(); as key) {
          <p role="alert" class="text-destructive text-sm">{{ key | translate: i18n.locale() }}</p>
        }
        <!-- Desktop: the summary shares the first row with the first tour, so the two cards are always the same height; more tours go below. -->
        <div class="grid gap-4 lg:grid-cols-3 lg:gap-x-6">
        <ul class="flex flex-col gap-4 lg:contents">
          @for (item of cart.items(); track item.departureId) {
            <li hlmCard class="lg:col-span-2 lg:col-start-1">
              <div hlmCardContent class="grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-3 sm:grid-cols-[auto_1fr_auto]">
                @if (image(item); as src) {
                  <img [ngSrc]="src" alt="" width="96" height="96" class="size-20 shrink-0 rounded-2xl object-cover sm:row-span-2 sm:size-24" />
                }
                <div class="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                  <h2 class="font-heading text-xl">{{ title(item) | translate: i18n.locale() }}</h2>
                  <p>{{ date(item) }} · {{ time(item) }}</p>
                  <p class="text-muted-foreground">{{ details(item) }}</p>
                </div>
                <!-- people: under the date, aligned with the title; from sm it also takes the space under the price so both steppers (with ages) fit on one line -->
                <div class="col-span-full flex flex-wrap items-center gap-x-4 gap-y-2 text-sm sm:col-[2/-1] sm:row-start-2">
                  @for (kind of partyKinds; track kind) {
                    <div class="flex items-center gap-1.5">
                      <span class="text-muted-foreground max-sm:min-w-28">{{ (kind === 'adults' ? 'tour.adultsAge' : 'tour.childrenAge') | translate: i18n.locale() }}</span>
                      <button type="button" hlmBtn size="icon-sm" variant="outline" [disabled]="busy() || !canChange(item, kind, -1)" (click)="changeParty(item, kind, -1)" [attr.aria-label]="('booking.fewer' | translate: i18n.locale()) + ': ' + (title(item) | translate: i18n.locale())">−</button>
                      <span class="w-5 text-center tabular-nums">{{ item[kind] }}</span>
                      <button type="button" hlmBtn size="icon-sm" variant="outline" [disabled]="busy() || !canChange(item, kind, 1)" (click)="changeParty(item, kind, 1)" [attr.aria-label]="('booking.more' | translate: i18n.locale()) + ': ' + (title(item) | translate: i18n.locale())">+</button>
                    </div>
                  }
                </div>
                <!-- phones: price and actions in one row under the item; from sm, a column at the right -->
                <div class="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:flex-col sm:items-end">
                  <p class="font-medium tabular-nums">{{ money(item.quote.totalCents, item.currency) }}</p>
                  <div class="flex flex-wrap gap-2">
                    <app-change-selection [item]="item" (changed)="cart.replace($event.previous, $event.next)" />
                    <button hlmBtn type="button" size="icon-sm" variant="ghost" class="text-muted-foreground hover:text-destructive" (click)="cart.remove(item.departureId)" [attr.aria-label]="('cart.remove' | translate: i18n.locale()) + ': ' + (title(item) | translate: i18n.locale())">
                      <ng-icon name="lucideTrash2" aria-hidden="true" />
                    </button>
                    @if (cart.items().length > 1) {
                      <button hlmBtn type="button" size="sm" [disabled]="blocked()" (click)="reserve(item)">
                        {{ 'cart.reserveOne' | translate: i18n.locale() }}
                      </button>
                    }
                  </div>
                </div>
              </div>
            </li>
          }
        </ul>

        <section hlmCard class="lg:col-start-3 lg:row-start-1" id="cart-summary">
          <div hlmCardContent class="flex flex-col gap-3">
            @for (total of cart.totals(); track total.currency) {
              <p class="flex justify-between text-lg font-medium" aria-describedby="cart-tax-note">
                <span>{{ 'booking.total' | translate: i18n.locale() }}</span>
                <span class="tabular-nums">{{ money(total.cents, total.currency) }}<span class="text-muted-foreground" aria-hidden="true">*</span></span>
              </p>
            }
            <p class="text-muted-foreground text-xs" id="cart-tax-note"><span aria-hidden="true">(*) </span>{{ 'booking.taxIncluded' | translate: i18n.locale() }}</p>
            <!-- One reassuring line; the full policy is shown and accepted in the checkout, before paying. -->
            <p class="flex items-start gap-2 text-sm" id="cart-cancellation">
              <ng-icon name="lucideCheck" class="text-tierra mt-0.5 shrink-0" aria-hidden="true" />
              <span>{{ 'booking.dateChangePerk' | translate: i18n.locale() }} <a routerLink="/cancellation" target="_blank" class="text-muted-foreground underline underline-offset-4">{{ 'cart.policy' | translate: i18n.locale() }}</a></span>
            </p>
            <app-turnstile (tokenChange)="captcha.set($event)" />
            @if (cart.items().length === 1) {
              <button hlmBtn type="button" class="w-full" [disabled]="blocked()" (click)="reserve(cart.items()[0]!)">
                {{ (busy() ? 'booking.holding' : 'booking.continue') | translate: i18n.locale() }}
              </button>
            } @else {
              <p class="text-muted-foreground text-sm" id="cart-multi-note">
                {{ 'cart.multiNote' | translate: i18n.locale() }}
              </p>
            }
          </div>
        </section>
        </div>
      }
    </section>
  `,
})
export class Cart {
  protected readonly i18n = inject(I18nService);
  protected readonly cart = inject(CartService);
  private readonly catalog = inject(CatalogService);
  private readonly flow = inject(BookingFlow);
  private readonly api = inject(BookingApi);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  private readonly turnstile = viewChild(Turnstile);
  protected readonly captcha = signal<string | null>(null);
  /** Holding seats needs a solved Turnstile challenge when the site key is configured. */
  protected readonly blocked = computed(() => this.busy() || (this.turnstile()?.enabled === true && !this.captcha()));
  protected readonly error = signal<string | null>(null);

  constructor() {
    usePageMeta(() => ({ title: this.i18n.t('cart.title'), noindex: true }));
  }

  protected readonly partyKinds = ['adults', 'children'] as const;
  protected readonly detailPath = tourPath;
  protected readonly showEmpty = computed(() => this.cart.ready() && this.cart.items().length === 0);
  private readonly recent = inject(RecentTours);
  /** The empty cart is a starting point, not a dead end: the tours already looked at, then the featured ones. */
  protected readonly suggestions = computed(() => {
    const seen = this.recent.ids().flatMap((id) => this.catalog.tourById(id) ?? []);
    const fill = this.catalog.featuredTours().filter((tour) => !seen.includes(tour));
    // always a full row of four: what they looked at first, then the featured tours
    return { titleKey: seen.length ? 'cart.recent' : 'cart.suggestions', tours: [...seen, ...fill].slice(0, 4) };
  });

  protected image(item: BookingSelection): string | null {
    return this.catalog.tourById(item.tourSlug)?.image ?? null;
  }

  /** `Grupo · Español`: the format and language the price was quoted for. */
  protected details(item: BookingSelection): string {
    return [this.i18n.t(item.format === 'PRIVATE' ? 'tour.private' : 'tour.shared'), this.i18n.t(`lang.${item.language}`)].join(' · ');
  }

  protected canChange(item: BookingSelection, kind: 'adults' | 'children', delta: 1 | -1): boolean {
    const rules = this.catalog.booking();
    const next = item[kind] + delta;
    const minimum = kind === 'adults' ? rules.adultsMin : rules.childrenMin;
    return next >= minimum && item.adults + item.children + delta <= rules.peopleMax;
  }

  /** Changes the party of a cart item and quotes it again; seats are checked when it is reserved. */
  protected async changeParty(item: BookingSelection, kind: 'adults' | 'children', delta: 1 | -1): Promise<void> {
    if (this.busy() || !this.canChange(item, kind, delta)) {
      return;
    }

    const changed = { ...item, [kind]: item[kind] + delta };
    this.busy.set(true);
    this.error.set(null);
    const fresh = await this.api.quote({ departureId: changed.departureId, adults: changed.adults, children: changed.children, currency: changed.currency });
    this.busy.set(false);
    if (!fresh.ok) {
      this.error.set(fresh.status === 404 || fresh.status === 409 ? 'cart.unavailable' : holdErrorKey(fresh.status));
      return;
    }

    this.cart.add({ ...changed, quote: fresh.data });
  }

  protected title(item: BookingSelection): string {
    return this.catalog.tourById(item.tourSlug)?.titleKey ?? item.tourSlug;
  }

  protected date(item: BookingSelection): string {
    return limaDateLine(item.startsAt, this.i18n.locale());
  }

  protected time(item: BookingSelection): string {
    return limaTime(item.startsAt, this.i18n.locale());
  }

  protected money(cents: number, currency: string): string {
    return formatMoney(cents, currency, this.i18n.locale());
  }

  /**
   * Quotes the item again (the stored price can be old), holds its seats and moves it to checkout. If the price changed, the
   * cart shows the new one and the visitor decides again. The item stays in the cart until the booking is created.
   */
  protected async reserve(item: BookingSelection): Promise<void> {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    const fresh = await this.api.quote({
      departureId: item.departureId,
      adults: item.adults,
      children: item.children,
      currency: item.currency,
    });
    if (!fresh.ok) {
      this.busy.set(false);
      this.error.set(fresh.status === 404 || fresh.status === 409 ? 'cart.unavailable' : holdErrorKey(fresh.status));
      return;
    }

    const current = { ...item, quote: fresh.data };
    if (fresh.data.totalCents !== item.quote.totalCents) {
      this.cart.add(current);
      this.busy.set(false);
      this.error.set('cart.priceChanged');
      return;
    }

    const result = await this.flow.reserve(current, this.captcha());
    this.busy.set(false);
    // The token is single-use: the next attempt needs a new one.
    this.turnstile()?.reset();
    if (!result.ok) {
      this.error.set(holdErrorKey(result.status));
      return;
    }

    await this.router.navigateByUrl('/checkout');
  }
}
