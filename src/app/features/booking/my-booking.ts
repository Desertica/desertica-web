import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { injectFocusFirstInvalid } from '../../core/forms/focus-first-invalid';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircle, lucideCircleCheck } from '@ng-icons/lucide';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { PurchaseTracker } from '../../core/analytics/purchase';
import { BookingApi, type PublicBooking } from '../../core/api/booking-api';
import { BookingFlow } from '../../core/booking/booking-flow';
import { BookingCard } from './booking-card';
import { CancellationNote } from './cancellation-note';
import { formatMoney, limaDateLong } from '../../core/booking/format';
import { CatalogService } from '../../core/catalog/catalog';
import { withLocale } from '../../core/i18n/catalogs';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { LoadError } from '../../core/layout/load-error';
import { usePageMeta } from '../../core/seo/page-meta';

/**
 * Confirmation and "my booking". The e-mailed link carries `?token=`, which is moved into
 * sessionStorage and removed from the address bar; without a token the visitor asks for a new link
 * with the booking reference and e-mail. The payment options come from the booking itself, so
 * "Pay now" survives a reload. A confirmed booking publishes `purchase` through `PurchaseTracker`.
 */
@Component({
  selector: 'app-my-booking',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadError, CancellationNote, BookingCard, NgIcon, ReactiveFormsModule, RouterLink, TranslatePipe, HlmBadge, HlmButton, HlmCardImports, HlmFieldImports, HlmInput, HlmSkeleton],
  providers: [provideIcons({ lucideCircle, lucideCircleCheck })],
  template: `
    <section
      class="mx-auto flex flex-col gap-6 px-4 py-12 sm:px-6"
      [class]="booking() || loading() ? 'max-w-6xl lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-x-8 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-x-10' : 'max-w-3xl'"
    >
      <h1 class="font-heading text-3xl lg:col-start-1 lg:row-start-1">{{ 'myBooking.title' | translate: i18n.locale() }}</h1>

      @if (booking(); as current) {
        <!-- One copy of the booking card: first on phones, in the right column (sticky) on desktop. -->
        <aside class="flex flex-col gap-3 lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span class="text-muted-foreground">{{ 'myBooking.reference' | translate: i18n.locale() }} <strong class="text-foreground" id="booking-reference">{{ current.reference }}</strong></span>
            <span hlmBadge [variant]="current.status === 'CONFIRMED' || current.status === 'COMPLETED' ? 'default' : 'secondary'" id="booking-status">{{ 'myBooking.status.' + current.status | translate: i18n.locale() }}</span>
          </div>
          <app-booking-card [booking]="current" />
        </aside>

        <div class="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-2">
          <!-- What is still to do before the tour, each with its own button. -->
          <section hlmCard id="booking-todo"><div hlmCardContent class="flex flex-col gap-5">
            <h2 class="font-heading text-xl">{{ 'myBooking.todo' | translate: i18n.locale() }}</h2>
            <ul class="flex flex-col divide-y">
              <li class="flex flex-wrap items-center justify-between gap-3 pb-4">
                <span class="flex items-start gap-2">
                  <ng-icon [name]="current.pendingCents > 0 ? 'lucideCircle' : 'lucideCircleCheck'" class="mt-0.5 shrink-0" [class.text-tierra]="current.pendingCents === 0" aria-hidden="true" />
                  <span class="flex flex-col gap-0.5">
                    <span class="font-medium">{{ (current.pendingCents === 0 ? 'myBooking.paidAll' : current.paidCents > 0 ? 'myBooking.payRest' : 'myBooking.payBooking') | translate: i18n.locale() }}</span>
                    @if (current.pendingCents > 0 && current.paidCents > 0) {
                      <span class="text-muted-foreground text-sm" id="booking-balance-due">{{ balanceDue(current.pendingCents) }}</span>
                    }
                  </span>
                </span>
                @if (current.status === 'PENDING_PAYMENT' && canPay()) {
                  <a hlmBtn [routerLink]="['/checkout/payment', current.reference]" id="booking-pay">{{ 'myBooking.pay' | translate: i18n.locale() }} · {{ money(current.pendingCents) }}</a>
                }
              </li>
              @for (waiver of current.waivers ?? []; track waiver.token) {
                <li class="flex flex-wrap items-center justify-between gap-3 py-4">
                  <span class="flex items-start gap-2">
                    <ng-icon [name]="waiver.status === 'SIGNED' ? 'lucideCircleCheck' : 'lucideCircle'" class="mt-0.5 shrink-0" [class.text-tierra]="waiver.status === 'SIGNED'" aria-hidden="true" />
                    <span>{{ 'myBooking.waiverOf' | translate: i18n.locale() }} {{ waiver.passengerName ?? '—' }} · {{ 'myBooking.waiver.' + waiver.status | translate: i18n.locale() }}</span>
                  </span>
                  @if (waiver.status === 'PENDING' && waiver.token) {
                    <!-- a full page load, not a router link: GTM skips pages whose URL carries a credential only on the first load -->
                    <a hlmBtn variant="outline" size="sm" [href]="waiverHref(waiver.token)">{{ 'myBooking.signWaiver' | translate: i18n.locale() }}</a>
                  }
                </li>
              }
              @if (current.passengers?.length) {
                <li class="text-muted-foreground pt-4 text-sm">{{ 'myBooking.passengers' | translate: i18n.locale() }}: {{ passengerNames() }}</li>
              }
            </ul>
            @if (whatsapp(); as href) {
              <a hlmBtn variant="outline" class="w-full sm:w-fit" [href]="href" target="_blank" rel="noopener noreferrer" id="booking-whatsapp">
                {{ 'myBooking.help' | translate: i18n.locale() }}
              </a>
            }
          </div></section>

          @if (current.documents?.length) {
            <section hlmCard><div hlmCardContent class="flex flex-col gap-3">
              <h2 class="font-heading text-xl">{{ 'myBooking.documents' | translate: i18n.locale() }}</h2>
              <ul class="flex flex-col gap-1 text-sm">
                @for (document of current.documents; track document.number) {
                  <li><a [href]="document.pdfUrl" target="_blank" rel="noopener noreferrer" class="underline underline-offset-4">{{ document.number }}</a></li>
                }
              </ul>
            </div></section>
          }

          <section class="flex flex-col gap-2 text-sm">
            <h2 class="font-heading text-lg">{{ 'myBooking.cancellation' | translate: i18n.locale() }}</h2>
            <app-cancellation-note id="my-booking-cancellation" />
          </section>
        </div>
      } @else if (loading()) {
        <!-- while the booking loads: the shape of what is coming, not a blank page -->
        <hlm-skeleton class="h-40 w-full lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-72" />
        <div role="status" class="lg:col-start-1 lg:row-start-2">
          <span class="sr-only">{{ 'myBooking.loading' | translate: i18n.locale() }}</span>
          <hlm-skeleton class="h-56 w-full" />
        </div>
      } @else {
        <p class="text-muted-foreground">{{ 'myBooking.lead' | translate: i18n.locale() }}</p>
        @if (denied()) {
          <p class="text-destructive" role="alert" id="booking-denied">{{ 'myBooking.denied' | translate: i18n.locale() }}</p>
        }
        @if (loadFailed()) {
          <app-load-error messageKey="myBooking.loadError" />
        }
        @if (sent()) {
          <p role="status" id="booking-sent">{{ 'myBooking.sent' | translate: i18n.locale() }}</p>
        } @else {
          <form class="flex flex-col gap-4" [formGroup]="access" (ngSubmit)="requestAccess()" novalidate>
            <div hlmField>
              <label hlmFieldLabel for="access-reference">{{ 'myBooking.reference' | translate: i18n.locale() }}</label>
              <input hlmInput id="access-reference" formControlName="reference" maxlength="64" autocomplete="off" />
              @if (touched(access.controls.reference)) {
                <hlm-field-error [forceShow]="true">{{ 'checkout.errorRequired' | translate: i18n.locale() }}</hlm-field-error>
              }
            </div>
            <div hlmField>
              <label hlmFieldLabel for="access-email">{{ 'checkout.email' | translate: i18n.locale() }}</label>
              <input hlmInput id="access-email" type="email" formControlName="email" autocomplete="email" maxlength="254" />
              @if (touched(access.controls.email)) {
                <hlm-field-error [forceShow]="true">{{ 'checkout.errorEmail' | translate: i18n.locale() }}</hlm-field-error>
              }
            </div>
            @if (accessError()) {
              <p class="text-destructive text-sm" role="alert">{{ 'checkout.errorGeneric' | translate: i18n.locale() }}</p>
            }
            <button hlmBtn type="submit" id="access-submit" class="w-fit" [disabled]="sending()">
              {{ 'myBooking.sendLink' | translate: i18n.locale() }}
            </button>
          </form>
        }
      }
    </section>
  `,
})
export class MyBooking {
  private readonly api = inject(BookingApi);
  private readonly flow = inject(BookingFlow);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly purchases = inject(PurchaseTracker);
  private readonly catalog = inject(CatalogService);

  /** Booking reference from the path; absent on `/booking`. */
  readonly reference = input<string>();
  protected readonly i18n = inject(I18nService);
  private readonly focusFirstInvalid = injectFocusFirstInvalid();
  protected readonly booking = signal<PublicBooking | null>(null);
  protected readonly loading = signal(false);
  protected readonly denied = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly sent = signal(false);
  protected readonly sending = signal(false);
  protected readonly accessError = signal(false);
  private readonly attempted = signal(false);
  protected readonly access = new FormGroup({
    reference: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(64)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
  });

  protected readonly date = computed(() => {
    const at = this.booking()?.startsAt;
    return at ? limaDateLong(at, this.i18n.locale()) : '';
  });
  /** The rest of a deposit booking is due on the day of the tour (owner's rule); the date is the departure's. */
  protected balanceDue(pendingCents: number): string {
    return this.i18n.t('myBooking.balanceDue').replace('{balance}', this.money(pendingCents)).replace('{date}', this.date());
  }
  protected readonly passengerNames = computed(() =>
    (this.booking()?.passengers ?? []).map((person) => `${person.firstName} ${person.lastName}`).join(', '),
  );
  protected readonly canPay = computed(() => (this.booking()?.paymentOptions.length ?? 0) > 0);
  protected readonly whatsapp = computed(() => this.catalog.contact().whatsapp);

  /** A full page load, not a router link: GTM skips pages whose URL carries a credential only on the first load. */
  protected waiverHref(token: string): string {
    return withLocale(`/waiver/${encodeURIComponent(token)}`, this.i18n.locale());
  }

  constructor() {
    usePageMeta(() => ({ title: this.i18n.t('myBooking.title'), noindex: true }));
    afterNextRender(() => void this.init());
  }

  protected touched(control: FormControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }

  protected money(cents: number): string {
    return formatMoney(cents, this.booking()?.currency ?? 'USD', this.i18n.locale());
  }

  protected async requestAccess(): Promise<void> {
    this.attempted.set(true);
    this.access.markAllAsTouched();
    if (this.access.invalid) {
      this.focusFirstInvalid();
      return;
    }
    if (this.sending()) {
      return;
    }

    this.sending.set(true);
    this.accessError.set(false);
    const result = await this.api.requestBookingAccess({
      reference: this.access.controls.reference.value.trim(),
      email: this.access.controls.email.value.trim(),
    });
    this.sending.set(false);
    // The API answers the same whether or not the reference exists, so the screen does too.
    if (result.ok) {
      this.sent.set(true);
    } else {
      this.accessError.set(true);
    }
  }

  private async init(): Promise<void> {
    const reference = this.reference();
    if (reference) {
      this.access.controls.reference.setValue(reference);
    }

    const emailed = this.route.snapshot.queryParamMap.get('token');
    if (reference && emailed) {
      this.flow.remember(reference, { accessToken: emailed });
      await this.router.navigate([], { queryParams: { token: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }

    const token = reference ? this.flow.remembered(reference)?.accessToken : undefined;
    if (!reference || !token) {
      return;
    }

    this.loading.set(true);
    const result = await this.api.booking(reference, token);
    this.loading.set(false);
    if (!result.ok) {
      if (result.status === 401 || result.status === 404) {
        this.denied.set(true);
      } else {
        this.loadFailed.set(true);
      }

      return;
    }

    this.booking.set(result.data);
    this.purchases.record(result.data);
  }
}
