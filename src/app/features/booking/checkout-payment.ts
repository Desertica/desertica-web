import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { PurchaseTracker } from '../../core/analytics/purchase';
import {
  BookingApi,
  type PayTarget,
  type PaymentKind,
  type PublicBooking,
} from '../../core/api/booking-api';
import { BookingFlow } from '../../core/booking/booking-flow';
import { formatMoney } from '../../core/booking/format';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { usePageMeta } from '../../core/seo/page-meta';
import { PaymentStep, type PaymentOutcome } from '../payment/payment-step';
import { BookingCard } from './booking-card';

/**
 * Payment step of the checkout. The booking (read back from the API with its access token) says
 * which gateways and kinds of payment are open and for how much; `PaymentStep` does the paying and
 * this page reports a confirmed payment once, as `purchase`.
 */
@Component({
  selector: 'app-checkout-payment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, HlmButton, HlmCardImports, HlmSkeleton, BookingCard, PaymentStep],
  template: `
    <section class="mx-auto max-w-6xl px-4 pt-6 pb-44 sm:px-6 lg:pt-10 lg:pb-16">
      <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-10">
        <div class="flex min-w-0 flex-col gap-6">
          <h1 class="font-heading text-3xl">{{ 'payment.title' | translate: i18n.locale() }}</h1>

          @if (missing()) {
            <div hlmCard><div hlmCardContent class="flex flex-col gap-4">
              <p id="payment-missing">{{ 'payment.missing' | translate: i18n.locale() }}</p>
              <a hlmBtn routerLink="/booking" class="w-fit">{{ 'myBooking.title' | translate: i18n.locale() }}</a>
            </div></div>
          } @else if (booking(); as current) {
            <!-- phones: the booking first, then the payment -->
            <app-booking-card class="lg:hidden" [booking]="current" />
            <div hlmCard><div hlmCardContent class="flex flex-col gap-6">
              <p class="text-muted-foreground text-sm">
                {{ 'myBooking.reference' | translate: i18n.locale() }}:
                <strong class="text-foreground" id="payment-reference">{{ current.reference }}</strong>
              </p>
              @if (current.pendingCents > 0 || paidNow()) {
                <app-payment-step
                  [target]="target()"
                  [currency]="current.currency"
                  [options]="current.paymentOptions"
                  [amounts]="amounts()"
                  [reference]="current.reference"
                  [paidBefore]="paidBefore()"
                  (settled)="onSettled($event)"
                />
              } @else {
                <p id="payment-settled">{{ 'payment.nothingDue' | translate: i18n.locale() }}</p>
              }
            </div></div>
            <a hlmBtn variant="link" class="w-fit px-0" [routerLink]="['/booking', current.reference]">
              {{ 'payment.viewBooking' | translate: i18n.locale() }}
            </a>
          } @else if (failed()) {
            <p class="text-destructive" role="alert">{{ 'myBooking.loadError' | translate: i18n.locale() }}</p>
          } @else {
            <!-- while the booking loads: the shape of what is coming, not a blank page -->
            <div role="status" class="flex flex-col gap-4">
              <span class="sr-only">{{ 'myBooking.loading' | translate: i18n.locale() }}</span>
              <hlm-skeleton class="h-28 w-full lg:hidden" />
              <hlm-skeleton class="h-64 w-full" />
            </div>
          }
        </div>

        <aside class="hidden lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:block">
          @if (booking(); as current) {
            <app-booking-card [booking]="current" />
          } @else if (!missing() && !failed()) {
            <hlm-skeleton class="h-72 w-full" />
          }
        </aside>
      </div>
    </section>
  `,
})
export class CheckoutPayment {
  private readonly api = inject(BookingApi);
  private readonly flow = inject(BookingFlow);
  private readonly purchases = inject(PurchaseTracker);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly reference = input.required<string>();
  protected readonly i18n = inject(I18nService);
  protected readonly booking = signal<PublicBooking | null>(null);
  protected readonly missing = signal(false);
  protected readonly failed = signal(false);
  /** Set once a payment went through, so the step stays up to show its result. */
  protected readonly paidNow = signal(false);
  /** What had been paid when the visitor arrived: the API must report more than this. */
  protected readonly paidBefore = signal(0);
  private readonly accessToken = signal('');

  protected readonly target = computed<PayTarget>(() => ({
    type: 'booking',
    reference: this.reference(),
    accessToken: this.accessToken(),
  }));
  /** Amounts come from the booking: the API decides the deposit, not this page. */
  protected readonly amounts = computed<Partial<Record<PaymentKind, number>>>(() => {
    const booking = this.booking();
    return booking
      ? {
          FULL: booking.totalCents,
          DEPOSIT: booking.depositCents ?? undefined,
          BALANCE: booking.pendingCents,
        }
      : {};
  });

  constructor() {
    usePageMeta(() => ({ title: this.i18n.t('payment.title'), noindex: true }));
    afterNextRender(() => void this.load());
  }

  protected money(cents: number): string {
    return formatMoney(cents, this.booking()?.currency ?? 'USD', this.i18n.locale());
  }

  protected onSettled(outcome: PaymentOutcome): void {
    this.paidNow.set(true);
    if (outcome.status === 'confirmed') {
      this.booking.set(outcome.booking);
      this.purchases.record(outcome.booking);
    }
  }

  private async load(): Promise<void> {
    if (!this.browser) {
      return;
    }

    const remembered = this.flow.remembered(this.reference());
    if (!remembered) {
      this.missing.set(true);
      return;
    }

    this.accessToken.set(remembered.accessToken);
    const result = await this.api.booking(this.reference(), remembered.accessToken);
    if (result.ok) {
      this.paidBefore.set(result.data.paidCents);
      this.booking.set(result.data);
    } else if (result.status === 401 || result.status === 404) {
      this.missing.set(true);
    } else {
      this.failed.set(true);
    }
  }
}
