import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMap } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { CancellationNote } from './cancellation-note';
import { BookingApi } from '../../core/api/booking-api';
import { BookingFlow, holdErrorKey, type BookingSelection } from '../../core/booking/booking-flow';
import { CartService } from '../../core/booking/cart';
import { formatMoney, limaDateLong, limaTime } from '../../core/booking/format';
import { CatalogService } from '../../core/catalog/catalog';
import { tourPath } from '../../core/catalog/tours';
import { TourCard } from '../../core/layout/tour-card';
import { Turnstile } from '../../core/forms/turnstile';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { usePageMeta } from '../../core/seo/page-meta';

/**
 * The cart: tours picked on the tour pages. The payment is still one tour at a time (the API pays one
 * booking per checkout), so each item has its own "Reserve" button; with a single item that is the main action.
 */
@Component({
  selector: 'app-cart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CancellationNote, NgIcon, NgOptimizedImage, RouterLink, TranslatePipe, HlmButton, HlmCardImports, TourCard, Turnstile],
  providers: [provideIcons({ lucideMap })],
  template: `
    <section class="mx-auto flex flex-col gap-6 px-4 py-12 sm:px-6" [class.max-w-3xl]="!showEmpty()" [class.max-w-6xl]="showEmpty()">
      <h1 class="font-heading text-3xl">{{ 'cart.title' | translate: i18n.locale() }}</h1>

      @if (!cart.ready()) {
        <!-- the saved cart is read after hydration; nothing is shown until then -->
      } @else if (showEmpty()) {
        <div id="cart-empty" class="bg-muted/40 flex flex-col items-center gap-4 rounded-3xl px-6 py-10 text-center sm:py-14">
          <span class="bg-tierra/10 text-tierra flex size-14 items-center justify-center rounded-full" aria-hidden="true">
            <ng-icon name="lucideMap" size="1.75rem" />
          </span>
          <h2 class="font-heading text-2xl">{{ 'cart.emptyTitle' | translate: i18n.locale() }}</h2>
          <p class="text-muted-foreground max-w-md">{{ 'cart.empty' | translate: i18n.locale() }}</p>
          <div class="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <a hlmBtn routerLink="/tours" class="w-full sm:w-auto">{{ 'cart.browse' | translate: i18n.locale() }}</a>
            <a hlmBtn variant="outline" class="w-full sm:w-auto" [routerLink]="planTrip().path">{{ planTrip().labelKey | translate: i18n.locale() }}</a>
          </div>
        </div>
        @if (suggestions().length) {
          <h2 class="font-heading mt-6 text-2xl">{{ 'cart.suggestions' | translate: i18n.locale() }}</h2>
          <div class="grid gap-3 md:grid-cols-3" id="cart-suggestions">
            @for (tour of suggestions(); track tour.id) {
              <a class="block" [routerLink]="detailPath(tour.id)">
                <app-tour-card [tour]="tour" />
              </a>
            }
          </div>
        }
      } @else {
        @if (error(); as key) {
          <p role="alert" class="text-destructive text-sm">{{ key | translate: i18n.locale() }}</p>
        }
        <ul class="flex flex-col gap-4">
          @for (item of cart.items(); track item.departureId) {
            <li hlmCard>
              <div hlmCardContent class="flex flex-col gap-4 sm:flex-row sm:items-start">
                @if (image(item); as src) {
                  <img [ngSrc]="src" alt="" width="96" height="96" class="size-20 shrink-0 rounded-2xl object-cover sm:size-24" />
                }
                <div class="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                  <h2 class="font-heading text-xl">{{ title(item) | translate: i18n.locale() }}</h2>
                  <p>{{ date(item) }} · {{ time(item) }}</p>
                  <p class="text-muted-foreground">{{ details(item) }}</p>
                  <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                    @for (kind of partyKinds; track kind) {
                      <div class="flex items-center gap-2">
                        <span class="text-muted-foreground">{{ (kind === 'adults' ? 'cart.adults' : 'cart.children') | translate: i18n.locale() }}</span>
                        <button type="button" hlmBtn size="icon-sm" variant="outline" [disabled]="busy() || !canChange(item, kind, -1)" (click)="changeParty(item, kind, -1)" [attr.aria-label]="('booking.fewer' | translate: i18n.locale()) + ': ' + (title(item) | translate: i18n.locale())">−</button>
                        <span class="w-5 text-center tabular-nums">{{ item[kind] }}</span>
                        <button type="button" hlmBtn size="icon-sm" variant="outline" [disabled]="busy() || !canChange(item, kind, 1)" (click)="changeParty(item, kind, 1)" [attr.aria-label]="('booking.more' | translate: i18n.locale()) + ': ' + (title(item) | translate: i18n.locale())">+</button>
                      </div>
                    }
                  </div>
                </div>
                <div class="flex flex-col items-start gap-2 sm:items-end">
                  <p class="font-medium tabular-nums">{{ money(item.quote.totalCents, item.currency) }}</p>
                  <div class="flex flex-wrap gap-2">
                    <a hlmBtn size="sm" variant="ghost" [routerLink]="['/tours', item.tourSlug]">{{ 'cart.changeDate' | translate: i18n.locale() }}</a>
                    <button hlmBtn type="button" size="sm" variant="outline" (click)="cart.remove(item.departureId)">
                      {{ 'cart.remove' | translate: i18n.locale() }}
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

        <section hlmCard>
          <div hlmCardContent class="flex flex-col gap-3">
            @for (total of cart.totals(); track total.currency) {
              <p class="flex justify-between text-lg font-medium" aria-describedby="cart-tax-note">
                <span>{{ 'booking.total' | translate: i18n.locale() }}</span>
                <span class="tabular-nums">{{ money(total.cents, total.currency) }}<span class="text-muted-foreground" aria-hidden="true">*</span></span>
              </p>
            }
            <p class="text-muted-foreground text-xs" id="cart-tax-note"><span aria-hidden="true">(*) </span>{{ 'booking.taxIncluded' | translate: i18n.locale() }}</p>
            <app-cancellation-note id="cart-cancellation" />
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
  protected readonly planTrip = this.catalog.planTrip;
  protected readonly detailPath = tourPath;
  protected readonly showEmpty = computed(() => this.cart.ready() && this.cart.items().length === 0);
  /** The empty cart is a starting point, not a dead end: the first three featured tours. */
  protected readonly suggestions = computed(() => this.catalog.featuredTours().slice(0, 3));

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
    return limaDateLong(item.startsAt, this.i18n.locale());
  }

  protected time(item: BookingSelection): string {
    return limaTime(item.startsAt, this.i18n.locale());
  }

  protected people(item: BookingSelection): string {
    const adults = `${item.adults} ${this.i18n.t('cart.adults')}`;
    return item.children ? `${adults}, ${item.children} ${this.i18n.t('cart.children')}` : adults;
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
