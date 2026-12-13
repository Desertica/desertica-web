import { Location, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { injectFocusFirstInvalid } from '../../core/forms/focus-first-invalid';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmComboboxImports } from '@spartan-ng/helm/combobox';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmRadioGroupImports } from '@spartan-ng/helm/radio-group';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { AnalyticsService, centsToMajor } from '../../core/analytics/analytics';
import { tourItem } from '../../core/analytics/items';
import { AttributionService } from '../../core/analytics/attribution';
import { ConsentService } from '../../core/analytics/consent';
import { PublicData } from '../../core/api/public-data';
import { BookingApi, type CreatePublicBooking, type LegalDocument, type PayTarget, type PublicBooking } from '../../core/api/booking-api';
import { PurchaseTracker } from '../../core/analytics/purchase';
import { PUBLIC_CONFIG } from '../../core/config/public-config';
import { CulqiLoader } from '../../core/payments/culqi-loader';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideChevronDown, lucideClock, lucideLock } from '@ng-icons/lucide';
import { PaymentStep, type PaymentOutcome } from '../payment/payment-step';
import { CheckoutSummary, amountToday } from './checkout-summary';
import { CheckoutStep } from '../../core/booking/checkout-step';
import { FloatingUi } from '../../core/layout/floating-ui';
import { CartService } from '../../core/booking/cart';
import { BookingFlow, type BookingSelection, fullDayBooking } from '../../core/booking/booking-flow';
import { CancellationNote } from './cancellation-note';
import { clock, depositText, formatMoney, limaDateLong, limaTime } from '../../core/booking/format';
import { CatalogService } from '../../core/catalog/catalog';
import { TourPrices } from '../../core/catalog/tour-prices';
import type { CountryCode } from 'libphonenumber-js/min';
import { applyPhoneInput, DEFAULT_PHONE_COUNTRY, isValidWhatsapp, type PhoneCountry, phoneCountries, toE164 } from '../contact/phone';
import { PhoneCountryPicker } from '../contact/phone-country';
import { type IdDocType, billingDocTypes, isValidIdDocument } from '../../core/forms/id-document';
import { RequiredNote } from '../../core/forms/required-note';
import { Turnstile } from '../../core/forms/turnstile';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { usePageMeta } from '../../core/seo/page-meta';

type LegalKind = 'TERMS' | 'PRIVACY' | 'CANCELLATION';
type BillingMode = 'none' | 'named' | 'factura';
const LEGAL_KINDS: readonly LegalKind[] = ['TERMS', 'PRIVACY', 'CANCELLATION'];
const LEGAL_PATH: Record<LegalKind, string> = {
  TERMS: '/terms',
  PRIVACY: '/privacy',
  CANCELLATION: '/cancellation',
};

const text = (max: number, required = true) =>
  new FormControl('', {
    nonNullable: true,
    validators: [...(required ? [Validators.required] : []), Validators.maxLength(max)],
  });

/** A traveller as on their document: names and the document itself (DNI, CE or passport). */
function personGroup(idDocType: IdDocType = 'DNI') {
  const type = new FormControl<IdDocType>(idDocType, { nonNullable: true });
  // On the number itself, so the field turns red and takes the focus like the others.
  const number = new FormControl('', {
    nonNullable: true,
    validators: [
      Validators.required,
      Validators.maxLength(12),
      (control) => (!control.value?.trim() || isValidIdDocument(type.value, control.value) ? null : { document: true }),
    ],
  });
  type.valueChanges.subscribe(() => number.updateValueAndValidity());
  return new FormGroup({ firstName: text(80), lastName: text(80), idDocType: type, idDocNumber: number });
}

/** The document number has to fit the document type, and a factura needs an address. */
function billingValidator(group: AbstractControl): ValidationErrors | null {
  const value = group.value as { docType: string; idDocType: IdDocType; idDocNumber: string; address: string };
  const errors: ValidationErrors = {};
  if (!isValidIdDocument(value.idDocType, value.idDocNumber ?? '')) {
    errors['document'] = true;
  }

  if (value.docType === 'FACTURA' && !value.address?.trim()) {
    errors['address'] = true;
  }

  return Object.keys(errors).length ? errors : null;
}

/** The booking this checkout created, kept so the summary and the pay button work after the hold is gone. */
type Booked = { booking: PublicBooking; accessToken: string; selection: BookingSelection; kind: 'FULL' | 'DEPOSIT' };

/**
 * Checkout (booking engine only): countdown on the seat hold, customer, passengers, billing
 * document, the legal documents with the versions the API publishes, and the payment. "Pay $X"
 * creates the booking and opens Culqi on this same page; if the payment fails or the window is
 * closed, the data stays and the same button tries again. `/checkout/payment/:ref` remains for
 * links and reloads.
 */

/** «Mateo  vilchez » → «Mateo vilchez»: the boleta shows the name as typed, so stray spaces go. */
export const fullName = (first?: string | null, last?: string | null): string =>
  `${first ?? ''} ${last ?? ''}`.trim().replace(/\s+/g, ' ');

@Component({
  selector: 'app-checkout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CancellationNote,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    HlmButton,
    HlmCardImports,
    HlmCheckbox,
    HlmComboboxImports,
    HlmFieldImports,
    HlmInput,
    HlmInputGroupImports,
    HlmLabel,
    HlmTextarea,
    HlmRadioGroupImports,
    HlmSelectImports,
    PhoneCountryPicker,
    RequiredNote,
    Turnstile,
    NgIcon,
    PaymentStep,
    CheckoutSummary,
  ],
  providers: [provideIcons({ lucideArrowLeft, lucideChevronDown, lucideClock, lucideLock })],
  template: `
    <section class="mx-auto max-w-6xl px-4 pt-6 pb-12 sm:px-6 lg:pt-10 lg:pb-16">
      @if (!summary() || (!flow.hold() && !booked())) {
        <div class="mx-auto flex max-w-3xl flex-col gap-6">
          <h1 class="font-heading text-3xl">{{ 'checkout.title' | translate: i18n.locale() }}</h1>
          @if (unpaid(); as reference) {
            <p id="checkout-unpaid">{{ 'checkout.unpaid' | translate: i18n.locale() }} <strong>{{ reference }}</strong></p>
            <a hlmBtn class="w-fit" [routerLink]="['/checkout/payment', reference]">{{ 'checkout.unpaidPay' | translate: i18n.locale() }}</a>
          } @else {
            <p id="checkout-empty">{{ 'checkout.empty' | translate: i18n.locale() }}</p>
            <a hlmBtn routerLink="/tours" class="w-fit">{{ 'nav.tours' | translate: i18n.locale() }}</a>
          }
        </div>
      } @else {
        @let selection = summary()!;
        <!-- Phones: the summary folds into a bar under the header; desktop has it in the right column. -->
        <details class="bg-background border-border sticky top-[var(--header-h)] z-30 -mx-4 -mt-6 mb-6 border-b px-4 py-3 sm:-mx-6 sm:px-6 lg:hidden" id="checkout-summary-bar">
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span class="flex min-w-0 flex-col">
              <span class="truncate text-sm font-medium">{{ tourTitle() }}</span>
              <span class="text-muted-foreground inline-flex items-center gap-1 text-xs">
                {{ 'checkout.summary.details' | translate: i18n.locale() }}
                <ng-icon name="lucideChevronDown" class="in-[details[open]]:rotate-180" aria-hidden="true" />
              </span>
            </span>
            <span class="flex shrink-0 flex-col items-end">
              <span class="font-medium tabular-nums">{{ money(today()) }}</span>
              @if (!booked()) {
                <span class="text-muted-foreground inline-flex items-center gap-1 text-xs tabular-nums" [class.text-destructive]="flow.secondsLeft() <= 60" aria-hidden="true"
                  ><ng-icon name="lucideClock" aria-hidden="true" />{{ countdown() }}</span
                >
              }
            </span>
          </summary>
          <app-checkout-summary class="pt-4" [selection]="selection" [kind]="kind()" [canChange]="!booked()" (changeSelection)="onChanged($event)" />
        </details>

        <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-10">
          <div class="flex min-w-0 flex-col gap-6">
            <!-- 3rem tall, like the countdown band, so the form card and the summary card start at the same height -->
            <div class="flex items-center gap-2 lg:h-12">
              <button hlmBtn type="button" variant="ghost" size="icon" class="-ms-3 shrink-0" id="checkout-page-back" [attr.aria-label]="'checkoutHeader.back' | translate: i18n.locale()" (click)="location.back()">
                <ng-icon name="lucideArrowLeft" aria-hidden="true" />
              </button>
              <h1 class="font-heading text-3xl">{{ 'checkout.title' | translate: i18n.locale() }}</h1>
            </div>
            @if (!booked()) {
              <!-- phones see the countdown in the sticky summary bar; this copy is for screen readers -->
              <p role="timer" class="sr-only lg:hidden">{{ 'checkout.holdLeft' | translate: i18n.locale() }} {{ countdown() }}</p>
            }

        @if (flow.expired() && !booked()) {
          <div role="alert" class="flex flex-col gap-3" id="checkout-expired">
            <p class="text-destructive">{{ 'checkout.expired' | translate: i18n.locale() }}</p>
            <button hlmBtn type="button" class="w-fit" (click)="startOver()">
              {{ 'checkout.chooseAgain' | translate: i18n.locale() }}
            </button>
          </div>
        } @else {
          @if (!paid()) {
          <!-- The two steps are stacked cards (as Airbnb and Viator): the open one has its fields and buttons; the other shows only its title, or a line with what you entered. -->
          <form class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div hlmCard id="checkout-card-1" class="max-sm:[--card-spacing:--spacing(5)]"><div hlmCardContent class="flex flex-col gap-8">
            <div class="flex items-start justify-between gap-3">
              <h2 class="font-heading flex items-center gap-3 text-2xl" [attr.aria-current]="step() === 1 ? 'step' : null">
                <span class="flex size-7 shrink-0 items-center justify-center border text-sm font-semibold" [class.border-tierra]="step() === 1" [class.text-tierra]="step() === 1" aria-hidden="true">1</span>
                {{ 'checkout.stepDetails' | translate: i18n.locale() }}
              </h2>
              @if (step() === 2) {
                <button hlmBtn type="button" variant="link" size="sm" id="checkout-edit" [disabled]="sending()" (click)="step.set(1)">{{ 'checkout.edit' | translate: i18n.locale() }}</button>
              }
            </div>
            @if (step() === 1) {
            <app-required-note class="-mt-5" />
            <div id="checkout-step-1" class="flex flex-col gap-8">
            <fieldset hlmFieldSet [formGroup]="form.controls.customer">
              <!-- the card title already says "Your details" -->
              <legend hlmFieldLegend class="sr-only">{{ 'checkout.customer' | translate: i18n.locale() }}</legend>
              <div class="grid gap-4 sm:grid-cols-2">
                <div hlmField>
                  <label hlmFieldLabel for="c-first">{{ 'checkout.firstName' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                  <input hlmInput id="c-first" required formControlName="firstName" autocomplete="given-name" maxlength="80" />
                  @if (invalid(form.controls.customer.controls.firstName)) {
                    <hlm-field-error [forceShow]="true">{{ 'checkout.errorRequired' | translate: i18n.locale() }}</hlm-field-error>
                  }
                </div>
                <div hlmField>
                  <label hlmFieldLabel for="c-last">{{ 'checkout.lastName' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                  <input hlmInput id="c-last" required formControlName="lastName" autocomplete="family-name" maxlength="80" />
                  @if (invalid(form.controls.customer.controls.lastName)) {
                    <hlm-field-error [forceShow]="true">{{ 'checkout.errorRequired' | translate: i18n.locale() }}</hlm-field-error>
                  }
                </div>
                <div hlmField>
                  <label hlmFieldLabel for="c-email">{{ 'checkout.email' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                  <input hlmInput id="c-email" required type="email" formControlName="email" autocomplete="email" maxlength="254" />
                  @if (invalid(form.controls.customer.controls.email)) {
                    <hlm-field-error [forceShow]="true">{{ 'checkout.errorEmail' | translate: i18n.locale() }}</hlm-field-error>
                  }
                </div>
                <div hlmField class="min-w-0">
                  <label hlmFieldLabel for="c-phone">{{ 'contact.whatsapp' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                  <div hlmInputGroup class="min-w-0">
                    <hlm-input-group-addon class="ps-1">
                      <app-phone-country buttonId="c-phone-country" [country]="phoneCountry()" (countryChange)="onPhoneCountry($event)" />
                    </hlm-input-group-addon>
                    <input
                      hlmInputGroupInput
                      id="c-phone"
                      required
                      type="tel"
                      inputmode="tel"
                      autocomplete="tel"
                      maxlength="32"
                      [attr.placeholder]="'contact.whatsappPlaceholder' | translate: i18n.locale()"
                      formControlName="phone"
                      (input)="onPhoneInput()"
                    />
                  </div>
                  @if (invalid(form.controls.customer.controls.phone)) {
                    <hlm-field-error [forceShow]="true">{{ (form.controls.customer.controls.phone.hasError('required') ? 'checkout.errorRequired' : 'complaints.phoneError') | translate: i18n.locale() }}</hlm-field-error>
                  }
                </div>
                <div hlmField>
                  <label hlmFieldLabel for="c-country">{{ 'checkout.country' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                  <hlm-combobox [value]="customerCountry()" [itemToString]="countryLabel" [isItemEqualToValue]="sameCountry" (valueChange)="onCountry($event)">
                    <hlm-combobox-input inputId="c-country" [triggerAriaLabel]="'checkout.country' | translate: i18n.locale()" />
                    <hlm-combobox-content *hlmComboboxPortal>
                      <hlm-combobox-empty>{{ 'contact.noCountry' | translate: i18n.locale() }}</hlm-combobox-empty>
                      <div hlmComboboxList class="max-h-60 overflow-y-auto overscroll-contain">
                        @for (country of countries(); track country.code) {
                          <hlm-combobox-item [value]="country">{{ country.label }}</hlm-combobox-item>
                        }
                      </div>
                    </hlm-combobox-content>
                  </hlm-combobox>
                </div>
              </div>
            </fieldset>

            <fieldset hlmFieldSet>
              <legend hlmFieldLegend>{{ 'checkout.passengers' | translate: i18n.locale() }}</legend>
              <p class="text-muted-foreground text-sm">{{ 'checkout.passengersLead' | translate: i18n.locale() }}</p>
              @for (passenger of form.controls.passengers.controls; track $index) {
                <div role="group" [attr.aria-labelledby]="'p-title-' + $index" class="flex flex-col gap-4" [class]="$index ? 'border-border border-t pt-6' : ''" [formGroup]="passenger">
                  <p class="font-medium" [id]="'p-title-' + $index">{{ 'checkout.passenger' | translate: i18n.locale() }} {{ $index + 1 }}</p>
                  <div class="grid gap-4 sm:grid-cols-2">
                    <div hlmField>
                      <label hlmFieldLabel [for]="'p-first-' + $index">{{ 'checkout.firstName' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                      <input hlmInput [id]="'p-first-' + $index" required formControlName="firstName" maxlength="80" />
                      @if (invalid(passenger.controls.firstName)) {
                        <hlm-field-error [forceShow]="true">{{ 'checkout.errorRequired' | translate: i18n.locale() }}</hlm-field-error>
                      }
                    </div>
                    <div hlmField>
                      <label hlmFieldLabel [for]="'p-last-' + $index">{{ 'checkout.lastName' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                      <input hlmInput [id]="'p-last-' + $index" required formControlName="lastName" maxlength="80" />
                      @if (invalid(passenger.controls.lastName)) {
                        <hlm-field-error [forceShow]="true">{{ 'checkout.errorRequired' | translate: i18n.locale() }}</hlm-field-error>
                      }
                    </div>
                    <div hlmField>
                      <label hlmFieldLabel [for]="'p-doctype-' + $index">{{ 'checkout.docType' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                      <hlm-select formControlName="idDocType" [itemToString]="docLabel">
                        <hlm-select-trigger [buttonId]="'p-doctype-' + $index" class="w-full">
                          <hlm-select-value />
                        </hlm-select-trigger>
                        <hlm-select-content *hlmSelectPortal>
                          @for (type of passengerDocTypes; track type) {
                            <hlm-select-item [value]="type">{{ 'checkout.doc.' + type | translate: i18n.locale() }}</hlm-select-item>
                          }
                        </hlm-select-content>
                      </hlm-select>
                    </div>
                    <div hlmField>
                      <label hlmFieldLabel [for]="'p-doc-' + $index">{{ 'checkout.docNumber' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                      <input hlmInput [id]="'p-doc-' + $index" required formControlName="idDocNumber" maxlength="12" autocomplete="off" />
                      @if (invalid(passenger.controls.idDocNumber)) {
                        <hlm-field-error [forceShow]="true">{{ (passenger.controls.idDocNumber.hasError('required') ? 'checkout.errorRequired' : 'checkout.errorDocument') | translate: i18n.locale() }}</hlm-field-error>
                      }
                    </div>
                  </div>
                </div>
              }
            </fieldset>

            </div>

            <!-- Phones: the pay button stays at the bottom of the screen. -->
            <div class="bg-background/95 border-border fixed inset-x-0 bottom-0 z-30 flex flex-col gap-1.5 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:static lg:items-end lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                <button hlmBtn type="button" size="lg" id="checkout-next" class="w-full lg:w-auto" (click)="next()">
                  {{ 'checkout.next' | translate: i18n.locale() }}
                </button>
            </div>
            } @else {
              <p class="text-muted-foreground -mt-4 text-sm" id="checkout-details-line">{{ detailsLine() }}</p>
            }
            </div></div>

            <div hlmCard id="checkout-card-2" class="max-sm:[--card-spacing:--spacing(5)]"><div hlmCardContent class="flex flex-col gap-8">
            <h2 class="font-heading flex items-center gap-3 text-2xl" [class.text-muted-foreground]="step() === 1" [attr.aria-current]="step() === 2 ? 'step' : null">
              <span class="flex size-7 shrink-0 items-center justify-center border text-sm font-semibold" [class.border-tierra]="step() === 2" [class.text-tierra]="step() === 2" aria-hidden="true">2</span>
              {{ 'checkout.stepPay' | translate: i18n.locale() }}
            </h2>
            @if (step() === 2) {
            <app-required-note class="-mt-5" />
            <div id="checkout-step-2" class="flex flex-col gap-8">
            <!-- RCP art. 8: up to the cap a boleta may go without the buyer's data; above it, it carries their document. -->
            <fieldset hlmFieldSet [formGroup]="form.controls.billing" id="checkout-billing">
              <legend hlmFieldLegend>{{ 'checkout.billing' | translate: i18n.locale() }}</legend>
              <p class="text-muted-foreground text-sm" id="checkout-billing-lead">{{ (billingMode() === 'factura' ? 'checkout.receiptFacturaLead' : receiptNeedsId() ? 'checkout.receiptNeedsId' : 'checkout.receiptLead') | translate: i18n.locale() }}</p>
              <div class="flex flex-col gap-3">
                <label hlmLabel class="flex items-center gap-3" for="b-named">
                  <hlm-checkbox inputId="b-named" [checked]="billingMode() === 'named'" [disabled]="!!booked() || (receiptNeedsId() && billingMode() === 'named')" (checkedChange)="setBillingMode($event ? 'named' : 'none')" />
                  {{ 'checkout.receiptNamed' | translate: i18n.locale() }}
                </label>
                <label hlmLabel class="flex items-center gap-3" for="b-factura">
                  <hlm-checkbox inputId="b-factura" [checked]="billingMode() === 'factura'" [disabled]="!!booked()" (checkedChange)="setBillingMode($event ? 'factura' : 'none')" />
                  {{ 'checkout.receiptFactura' | translate: i18n.locale() }}
                </label>
              </div>
              @if (billingMode() === 'named') {
                <div class="grid gap-4 sm:grid-cols-2">
                  <div hlmField>
                    <label hlmFieldLabel for="b-type">{{ 'checkout.docType' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                    <hlm-select formControlName="idDocType" [itemToString]="docLabel">
                      <hlm-select-trigger buttonId="b-type" class="w-full">
                        <hlm-select-value />
                      </hlm-select-trigger>
                      <hlm-select-content *hlmSelectPortal>
                        @for (type of docTypes(); track type) {
                          <hlm-select-item [value]="type">{{ 'checkout.doc.' + type | translate: i18n.locale() }}</hlm-select-item>
                        }
                      </hlm-select-content>
                    </hlm-select>
                  </div>
                  <div hlmField>
                    <label hlmFieldLabel for="b-number">{{ 'checkout.docNumber' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                    <input hlmInput id="b-number" required formControlName="idDocNumber" maxlength="12" autocomplete="off" />
                    @if (submitted() && form.controls.billing.hasError('document')) {
                      <hlm-field-error [forceShow]="true">{{ 'checkout.errorDocument' | translate: i18n.locale() }}</hlm-field-error>
                    }
                  </div>
                </div>
              } @else if (billingMode() === 'factura') {
                <div class="grid gap-4 sm:grid-cols-2">
                  <div hlmField>
                    <label hlmFieldLabel for="b-number">{{ 'checkout.doc.RUC' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                    <input hlmInput id="b-number" required formControlName="idDocNumber" maxlength="11" inputmode="numeric" autocomplete="off" />
                    @if (submitted() && form.controls.billing.hasError('document')) {
                      <hlm-field-error [forceShow]="true">{{ 'checkout.errorDocument' | translate: i18n.locale() }}</hlm-field-error>
                    }
                  </div>
                  <div hlmField>
                    <label hlmFieldLabel for="b-name">{{ 'checkout.billingName' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                    <input hlmInput id="b-name" required formControlName="name" maxlength="200" autocomplete="organization" />
                    @if (invalid(form.controls.billing.controls.name)) {
                      <hlm-field-error [forceShow]="true">{{ 'checkout.errorRequired' | translate: i18n.locale() }}</hlm-field-error>
                    }
                  </div>
                  <div hlmField class="sm:col-span-2">
                    <label hlmFieldLabel for="b-address">{{ 'checkout.fiscalAddress' | translate: i18n.locale() }} <span class="text-tierra" aria-hidden="true">*</span></label>
                    <input hlmInput id="b-address" required formControlName="address" maxlength="200" autocomplete="street-address" />
                    @if (submitted() && form.controls.billing.hasError('address')) {
                      <hlm-field-error [forceShow]="true">{{ 'checkout.errorRequired' | translate: i18n.locale() }}</hlm-field-error>
                    }
                  </div>
                </div>
              }
            </fieldset>

            <!-- The booking is created for one kind; once it exists the choice is fixed, as the summary's "change". -->
            <fieldset hlmFieldSet [disabled]="!!booked()">
              <legend hlmFieldLegend>{{ 'checkout.payment' | translate: i18n.locale() }}</legend>
              <hlm-radio-group class="grid w-full gap-3 sm:grid-cols-2" name="paymentKind" [value]="booked()?.kind ?? form.controls.paymentKind.value" [disabled]="!!booked()" (valueChange)="onPaymentKind($event)">
                <label hlmLabel [class]="payOptionClass" for="k-full">
                  <hlm-radio value="FULL" inputId="k-full"><hlm-radio-indicator indicator /></hlm-radio>
                  <span class="flex min-w-0 flex-col gap-0.5">
                    <span>{{ 'tour.payFull' | translate: i18n.locale() }}</span>
                    <span class="font-heading text-lg tabular-nums">{{ money(selection.quote.totalCents) }}</span>
                  </span>
                </label>
                @if (selection.quote.depositCents > 0) {
                  <label hlmLabel [class]="payOptionClass" for="k-deposit">
                    <hlm-radio value="DEPOSIT" inputId="k-deposit"><hlm-radio-indicator indicator /></hlm-radio>
                    <span class="flex min-w-0 flex-col gap-0.5">
                      <span>{{ depositLine('booking.depositTitle', selection.quote) }}</span>
                      <span class="font-heading text-lg tabular-nums">{{ money(selection.quote.depositCents) }}</span>
                      <span class="text-muted-foreground text-xs">{{ depositLine('booking.depositRest', selection.quote) }}</span>
                    </span>
                  </label>
                }
              </hlm-radio-group>
            </fieldset>

            <div hlmField>
              <label hlmFieldLabel for="b-notes">{{ 'checkout.notes' | translate: i18n.locale() }}</label>
              <textarea hlmTextarea id="b-notes" rows="3" maxlength="1000" [formControl]="form.controls.notes"></textarea>
            </div>

            <fieldset hlmFieldSet>
              <legend hlmFieldLegend>{{ 'checkout.legal' | translate: i18n.locale() }}</legend>
              @if (legalFailed()) {
                <p class="text-destructive text-sm" role="alert" id="checkout-legal-error">{{ 'checkout.legalError' | translate: i18n.locale() }}</p>
              }
              <app-cancellation-note id="checkout-cancellation" textKey="checkout.cancellationNote" />
              <!-- One box for the three documents; the booking still sends the id of each one. -->
              <label class="flex items-start gap-3 text-sm" for="accept-all">
                <hlm-checkbox class="mt-0.5" required inputId="accept-all" [formControl]="form.controls.accept" />
                <!-- kept on one line: line breaks here would put spaces before the commas -->
                <span>@for (part of acceptParts(); track $index) {@if (part.kind) {<a [routerLink]="legalPath[part.kind]" target="_blank" class="underline underline-offset-4 focus-visible:underline">{{ part.text }}</a>} @else {{{ part.text }}}}<span class="text-tierra" aria-hidden="true"> *</span></span>
              </label>
              @if (invalid(form.controls.accept)) {
                <hlm-field-error [forceShow]="true">{{ 'checkout.errorAccept' | translate: i18n.locale() }}</hlm-field-error>
              }
              <p class="text-muted-foreground text-sm">
                <a routerLink="/complaints" class="underline underline-offset-4 focus-visible:underline">{{ 'checkout.complaints' | translate: i18n.locale() }}</a>
              </p>
            </fieldset>
            </div>

            <app-turnstile (tokenChange)="token.set($event)" />
            @if (submitted() && turnstileRequired() && !token()) {
              <p class="text-destructive text-sm" role="alert">{{ 'contact.captchaError' | translate: i18n.locale() }}</p>
            }
            }
            @if (error(); as key) {
              <p class="text-destructive text-sm" role="alert" id="checkout-error">{{ key | translate: i18n.locale() }}</p>
            }

            <!-- Once the booking exists Culqi's card form below has its own pay button. -->
            @if (step() === 2 && !booked()) {
            <!-- Phones: the pay button stays at the bottom of the screen. -->
            <div class="bg-background/95 border-border fixed inset-x-0 bottom-0 z-30 flex flex-col gap-1.5 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:static lg:items-end lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                <div class="flex gap-2 lg:justify-end">
                  <button hlmBtn type="button" variant="outline" size="lg" id="checkout-prev" [disabled]="sending()" (click)="step.set(1)">
                    {{ 'checkout.backStep' | translate: i18n.locale() }}
                  </button>
                  <button hlmBtn type="submit" size="lg" id="checkout-submit" class="flex-1 lg:flex-none" [disabled]="payDisabled()">
                    {{ submitLabel() }}
                  </button>
                </div>
                <p class="text-muted-foreground inline-flex items-center gap-1.5 text-xs" id="checkout-bank-note">
                  <ng-icon name="lucideLock" class="text-tierra shrink-0" aria-hidden="true" />
                  {{ 'checkout.bankNote' | translate: i18n.locale() }}
                </p>
            </div>
            }
            </div></div>
          </form>
          }

          @if (booked(); as current) {
            <app-payment-step
              [target]="payTarget()!"
              [currency]="current.booking.currency"
              [options]="current.booking.paymentOptions"
              [amounts]="payAmounts()"
              [reference]="current.booking.reference"
              [preset]="current.kind"
              [email]="form.controls.customer.controls.email.value"
              (settled)="onSettled($event)"
            />
            <a hlmBtn variant="outline" class="w-fit" id="checkout-view-booking" [routerLink]="['/booking', current.booking.reference]">
              {{ 'payment.viewBooking' | translate: i18n.locale() }}
            </a>
          }
        }
          </div>

          <!-- mt-6 = the gap under the title row: the countdown band (h-12) sits beside the title, the summary beside the form -->
          <aside class="hidden lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:mt-6 lg:block">
            @if (!booked()) {
              <p
                id="checkout-timer"
                role="timer"
                class="border-border bg-muted/40 flex h-12 items-center gap-2 border border-b-0 px-6 text-sm tabular-nums"
                [class.text-destructive]="flow.secondsLeft() <= 60"
              >
                <ng-icon name="lucideClock" [class.text-tierra]="flow.secondsLeft() > 60" aria-hidden="true" />
                {{ 'checkout.holdLeft' | translate: i18n.locale() }}
                <span class="ms-auto font-medium">{{ countdown() }}</span>
              </p>
            }
            <app-checkout-summary [selection]="selection" [kind]="kind()" [primary]="true" [canChange]="!booked()" (changeSelection)="onChanged($event)" />
          </aside>
        </div>
      }
    </section>
  `,
})
export class Checkout {
  private readonly api = inject(BookingApi);
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  private readonly analytics = inject(AnalyticsService);
  private readonly prices = inject(TourPrices);
  private readonly attribution = inject(AttributionService);
  private readonly consent = inject(ConsentService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly turnstile = viewChild(Turnstile);
  private readonly purchases = inject(PurchaseTracker);
  private readonly culqiLoader = inject(CulqiLoader);
  private readonly culqiKey = inject(PUBLIC_CONFIG).culqiPublicKey;
  /** Re-sent when a submission is retried after a network failure, so the API does not double-book. */
  private idempotencyKey: string | null = null;

  protected readonly i18n = inject(I18nService);
  private readonly focusFirstInvalid = injectFocusFirstInvalid();
  protected readonly flow = inject(BookingFlow);
  private readonly cart = inject(CartService);
  protected readonly legalPath = LEGAL_PATH;
  protected readonly legal = signal<Partial<Record<LegalKind, LegalDocument>>>({});
  protected readonly legalFailed = signal(false);
  protected readonly submitted = signal(false);
  /** 1: your details and passengers; 2: billing, how much to pay and the terms. */
  protected readonly step = signal<1 | 2>(1);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly headerStep = inject(CheckoutStep);
  protected readonly location = inject(Location);
  /** `Ana Perez · ana@example.com · +51 987 654 321`: step 1 once it is done. */
  protected detailsLine(): string {
    const { firstName, lastName, email, phone } = this.form.controls.customer.getRawValue();
    return [`${firstName} ${lastName}`.trim(), email, phone].filter(Boolean).join(' · ');
  }

  /** Goes to step 2 when step 1 is valid; otherwise shows its errors and focuses the first one. */
  protected next(): void {
    const { customer, passengers } = this.form.controls;
    customer.markAllAsTouched();
    passengers.markAllAsTouched();
    if (customer.invalid || passengers.invalid) {
      this.focusFirstInvalid(this.host.querySelector('#checkout-step-1'));
      return;
    }

    this.step.set(2);
    if (this.browser) {
      window.scrollTo({ top: 0 });
    }
  }
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly token = signal<string | null>(null);
  protected readonly turnstileRequired = computed(() => this.turnstile()?.enabled === true);
  protected readonly countries = computed(() => phoneCountries(this.i18n.locale()));
  protected readonly phoneCountry = signal<CountryCode>(DEFAULT_PHONE_COUNTRY);
  protected readonly docLabel = (type: string): string => this.i18n.t(`checkout.doc.${type}`);
  protected readonly countryLabel = (item: PhoneCountry | null | undefined): string => item?.label ?? '';
  protected readonly sameCountry = (item: PhoneCountry | null | undefined, selected: PhoneCountry | null | undefined): boolean =>
    item?.code === selected?.code;

  protected readonly form = new FormGroup({
    customer: new FormGroup({
      firstName: text(80),
      lastName: text(80),
      email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
      // required: bookings are handled over WhatsApp
      phone: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(32), (control) => this.validatePhone(control)] }),
      country: new FormControl<string>(DEFAULT_PHONE_COUNTRY, { nonNullable: true }),
    }),
    passengers: new FormArray<ReturnType<typeof personGroup>>([]),
    billing: new FormGroup(
      {
        docType: new FormControl<'BOLETA' | 'FACTURA'>('BOLETA', { nonNullable: true }),
        name: text(200),
        idDocType: new FormControl<IdDocType>('DNI', { nonNullable: true }),
        idDocNumber: text(12),
        address: text(200, false),
      },
      { validators: billingValidator },
    ),
    paymentKind: new FormControl<'FULL' | 'DEPOSIT'>('FULL', { nonNullable: true }),
    notes: text(1000, false),
    accept: new FormControl(false, { nonNullable: true, validators: Validators.requiredTrue }),
  });

  protected readonly docTypes = signal<readonly IdDocType[]>(billingDocTypes('BOLETA'));
  protected readonly passengerDocTypes = billingDocTypes('BOLETA');
  private readonly publicData = inject(PublicData);
  /** What the customer ticked: `none` is a boleta without their data ("CLIENTES VARIOS"). */
  private readonly billingChoice = signal<BillingMode>('none');
  /** RCP art. 8: above the cap (in PEN; always in USD) the boleta has to carry the buyer's document. */
  protected readonly receiptNeedsId = computed(() => {
    const selection = this.summary();
    const max = this.publicData.rules()?.anonymousBoletaMaxCents ?? 0;
    return !selection || !(max > 0 && selection.currency === 'PEN' && selection.quote.totalCents <= max);
  });
  protected readonly billingMode = computed<BillingMode>(() =>
    this.billingChoice() === 'none' && this.receiptNeedsId() ? 'named' : this.billingChoice(),
  );
  protected readonly payOptionClass =
    'border-input bg-card hover:bg-muted/50 flex w-full cursor-pointer items-center gap-3 rounded-3xl border px-4 py-3.5 [&:has([data-checked=true])]:border-primary';

  protected readonly booked = signal<Booked | null>(null);
  protected readonly paid = signal(false);
  protected readonly unpaid = signal<string | null>(null);
  protected readonly kind = toSignal(this.form.controls.paymentKind.valueChanges, { initialValue: this.form.controls.paymentKind.value });
  /** The selection on screen: the held one, or the one already booked. */
  protected readonly summary = computed(() => this.booked()?.selection ?? this.flow.selection());
  protected readonly today = computed(() => {
    const selection = this.summary();
    return selection ? amountToday(selection, this.booked()?.kind ?? this.kind()) : 0;
  });
  protected readonly payTarget = computed<PayTarget | null>(() => {
    const booked = this.booked();
    return booked ? { type: 'booking', reference: booked.booking.reference, accessToken: booked.accessToken } : null;
  });
  protected readonly payAmounts = computed(() => {
    const booking = this.booked()?.booking;
    return booking ? { FULL: booking.totalCents, DEPOSIT: booking.depositCents ?? undefined, BALANCE: booking.pendingCents } : {};
  });
  protected readonly payDisabled = computed(() => this.sending());
  /** "Pay $90", or "Pay $27 now" with the deposit. */
  protected readonly submitLabel = computed(() => {
    if (this.sending()) {
      return this.i18n.t('checkout.sending');
    }

    const deposit = this.today() !== this.summary()?.quote.totalCents;
    return this.i18n.t(deposit ? 'checkout.payNow' : 'checkout.pay').replace('{amount}', this.money(this.today()));
  });

  protected readonly tourTitle = computed(() => {
    const slug = this.summary()?.tourSlug;
    const tour = slug ? this.catalog.tourById(slug) : undefined;
    return tour ? this.i18n.t(tour.titleKey) : (slug ?? '');
  });
  protected readonly date = computed(() => {
    const at = this.flow.selection()?.startsAt;
    return at ? limaDateLong(at, this.i18n.locale()) : '';
  });
  protected readonly time = computed(() => {
    const at = this.flow.selection()?.startsAt;
    return at ? limaTime(at, this.i18n.locale()) : '';
  });
  protected readonly countdown = computed(() => clock(this.flow.secondsLeft()));
  private readonly customerValue = toSignal(this.form.controls.customer.valueChanges, { initialValue: this.form.controls.customer.getRawValue() });
  protected readonly customerCountry = computed(() => {
    const code = this.customerValue().country;
    return this.countries().find((item) => item.code === code) ?? null;
  });

  constructor() {
    // the header shows the steps while the form is on screen
    effect(() => this.headerStep.current.set(this.summary() && !this.paid() && !(this.flow.expired() && !this.booked()) ? this.step() : null));
    // the form's buttons are a fixed bar on phones: the page keeps room for it under the footer
    const floating = inject(FloatingUi);
    effect(() => floating.bottomBar.set(this.headerStep.current() !== null));
    inject(DestroyRef).onDestroy(() => {
      this.headerStep.current.set(null);
      floating.bottomBar.set(false);
    });
    usePageMeta(() => ({ title: this.i18n.t('checkout.title'), noindex: true }));

    afterNextRender(() => {
      this.flow.restore();
      this.unpaid.set(this.flow.unpaid());
      const selection = this.flow.selection();
      if (!selection) {
        return;
      }

      // Load the gateway while the visitor types, so "Pay" opens it at once.
      if (this.culqiKey) {
        this.culqiLoader.load().catch(() => undefined);
      }

      this.form.controls.paymentKind.setValue(selection.paymentKind ?? 'FULL');
      this.matchParty(selection);

      void this.loadLegal();
    });

    effect(() => {
      const group = this.form.controls.billing;
      if (untracked(this.booked)) {
        return;
      }

      if (this.billingMode() === 'none') {
        group.disable();
      } else {
        group.enable();
      }
    });

    // Keep the first passenger and the billing name in step with the customer until edited.
    this.form.controls.customer.valueChanges.subscribe((customer) => {
      const first = this.form.controls.passengers.at(0);
      if (first?.pristine) {
        first.patchValue({ firstName: customer.firstName ?? '', lastName: customer.lastName ?? '' }, { emitEvent: false });
      }

      // Travellers from abroad usually carry a passport: untouched document types follow the country.
      for (const person of this.form.controls.passengers.controls) {
        if (person.controls.idDocType.pristine) {
          person.controls.idDocType.setValue(this.defaultDocType(), { emitEvent: false });
        }
      }

      const billing = this.form.controls.billing.controls.name;
      if (billing.pristine && this.form.controls.billing.controls.docType.value === 'BOLETA') {
        billing.setValue(fullName(customer.firstName, customer.lastName), { emitEvent: false });
      }
    });
  }

  /** A boleta takes the name from the contact details; a factura asks for the razón social. */
  protected setBillingMode(mode: BillingMode): void {
    this.billingChoice.set(mode);
    const name = this.form.controls.billing.controls.name;
    if (mode === 'factura') {
      name.reset('');
    } else {
      const customer = this.form.controls.customer.getRawValue();
      name.reset(fullName(customer.firstName, customer.lastName));
    }

    this.onDocType(mode === 'factura' ? 'FACTURA' : 'BOLETA');
  }

  private defaultDocType(): IdDocType {
    return this.form.controls.customer.controls.country.value === 'PE' ? 'DNI' : 'PASSPORT';
  }

  protected invalid(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.submitted());
  }

  protected money(cents: number): string {
    return formatMoney(cents, this.summary()?.currency ?? 'USD', this.i18n.locale());
  }

  /** A deposit sentence (`booking.depositTitle`, `booking.depositRest`) with its percent and amounts. */
  protected depositLine(key: string, quote: { totalCents: number; depositCents: number }): string {
    return depositText(this.i18n.t(key), quote.totalCents, quote.depositCents, (cents) => this.money(cents));
  }

  /** `checkout.acceptAll` with its three bracketed parts turned into links, in the order terms, cancellation, privacy. */
  protected acceptParts(): { text: string; kind?: LegalKind }[] {
    const order: LegalKind[] = ['TERMS', 'CANCELLATION', 'PRIVACY'];
    let link = 0;
    return this.i18n
      .t('checkout.acceptAll')
      .split(/(\[[^\]]+\])/)
      .filter(Boolean)
      .map((text) => (text.startsWith('[') ? { text: text.slice(1, -1), kind: order[link++] } : { text }));
  }

  protected onCountry(value: unknown): void {
    const code = (value as PhoneCountry | null)?.code;
    if (code) {
      this.form.controls.customer.controls.country.setValue(code);
    }
  }

  protected onPhoneCountry(code: CountryCode): void {
    this.phoneCountry.set(code);
    this.form.controls.customer.controls.phone.updateValueAndValidity();
  }

  protected onPhoneInput(): void {
    const control = this.form.controls.customer.controls.phone;
    const applied = applyPhoneInput(control.value, this.phoneCountry());
    this.phoneCountry.set(applied.country);
    if (applied.national !== control.value) {
      control.setValue(applied.national, { emitEvent: false });
    }

    control.updateValueAndValidity();
  }

  private validatePhone(control: AbstractControl): ValidationErrors | null {
    const value = String(control.value ?? '').trim();
    return !value || isValidWhatsapp(value, this.phoneCountry()) ? null : { phone: true };
  }

  protected onDocType(value: unknown): void {
    if (value !== 'BOLETA' && value !== 'FACTURA') {
      return;
    }

    const billing = this.form.controls.billing.controls;
    billing.docType.setValue(value);
    const allowed = billingDocTypes(value);
    this.docTypes.set(allowed);
    if (!allowed.includes(billing.idDocType.value)) {
      billing.idDocType.setValue(allowed[0] ?? 'DNI');
    }

    this.form.controls.billing.updateValueAndValidity();
  }

  protected onPaymentKind(value: unknown): void {
    if (!this.booked() && (value === 'FULL' || value === 'DEPOSIT')) {
      this.form.controls.paymentKind.setValue(value);
    }
  }

  /** The date or party was changed in the summary's dialog: the cart follows, and so do the passenger entries. */
  protected onChanged(change: { previous: string; next: BookingSelection }): void {
    this.cart.replace(change.previous, change.next);
    this.matchParty(change.next);
  }

  /** One passenger entry per traveller; the ones already filled in are kept. */
  private matchParty(selection: BookingSelection): void {
    const passengers = this.form.controls.passengers;
    const party = selection.adults + selection.children;
    while (passengers.length < party) {
      passengers.push(personGroup(this.defaultDocType()));
    }

    while (passengers.length > party) {
      passengers.removeAt(passengers.length - 1);
    }
  }

  protected async startOver(): Promise<void> {
    const slug = this.flow.selection()?.tourSlug;
    await this.flow.release();
    await this.router.navigateByUrl(slug ? `/tours/${slug}` : '/tours');
  }

  protected onSettled(outcome: PaymentOutcome): void {
    this.paid.set(true);
    this.flow.markUnpaid(null);
    if (outcome.status === 'confirmed') {
      this.purchases.record(outcome.booking);
    }
  }

  protected async submit(): Promise<void> {
    // The booking exists already: Culqi's own form pays it.
    if (this.booked()) {
      return;
    }

    this.submitted.set(true);
    this.form.markAllAsTouched();
    // an error in your details or the passengers is shown where it is: back on step 1
    if (this.form.controls.customer.invalid || this.form.controls.passengers.invalid) {
      this.step.set(1);
    }
    if (this.form.invalid) {
      this.focusFirstInvalid();
    }
    const selection = this.flow.selection();
    const hold = this.flow.hold();
    const documents = this.legal();
    const accepted = LEGAL_KINDS.map((kind) => documents[kind]?.id);
    if (
      !selection ||
      !hold ||
      this.sending() ||
      this.form.invalid ||
      accepted.some((id) => !id) ||
      (this.turnstileRequired() && !this.token())
    ) {
      return;
    }

    this.sending.set(true);
    this.error.set(null);
    this.idempotencyKey ??= crypto.randomUUID();
    const body = this.payload(selection.adults, selection.children, hold.token, selection.currency, accepted as string[]);
    const result = selection.fullDay
      ? await this.api.createFullDayBooking(fullDayBooking(body, selection.fullDay), this.idempotencyKey)
      : await this.api.createBooking(body, this.idempotencyKey);
    this.sending.set(false);

    if (!result.ok) {
      this.turnstile()?.reset();
      this.token.set(null);
      if (result.status !== 0) {
        this.idempotencyKey = null;
      }

      this.error.set(
        result.status === 410
          ? 'checkout.expired'
          : result.status === 409
            ? 'checkout.errorSeats'
            : result.status === 422
              ? 'checkout.errorInvalid'
              : result.status === 429
                ? 'booking.errorBusy'
                : 'checkout.errorGeneric',
      );
      return;
    }

    const { booking, accessToken } = result.data;
    this.flow.remember(booking.reference, { accessToken });
    this.flow.markUnpaid(booking.reference);
    this.cart.remove(selection.departureId);
    const tour = this.catalog.tourById(selection.tourSlug);
    this.analytics.track('begin_checkout', {
      currency: selection.currency,
      value: centsToMajor(booking.totalCents),
      items: tour ? [{ ...tourItem(tour, this.i18n.t(tour.titleKey), selection.format, this.prices.amount(tour.id, selection.currency)), quantity: selection.adults + selection.children }] : [],
      event_id: booking.reference,
    });
    // The hold became the booking; the form stays on screen (read-only) and the payment opens here.
    this.booked.set({ booking, accessToken, selection, kind: this.form.controls.paymentKind.value });
    this.form.disable();
    this.flow.clear();
  }

  private payload(
    adults: number,
    children: number,
    holdToken: string,
    currency: 'USD' | 'PEN',
    legalIds: string[],
  ): CreatePublicBooking {
    const value = this.form.getRawValue();
    const optional = (input: string): string | undefined => input.trim() || undefined;
    const attribution = this.attribution.current();
    const anonymousId = this.consent.anonymousId();
    return {
      holdToken,
      currency,
      adults,
      children,
      customer: {
        firstName: value.customer.firstName.trim(),
        lastName: value.customer.lastName.trim(),
        email: value.customer.email.trim(),
        phone: value.customer.phone.trim() ? (toE164(value.customer.phone, this.phoneCountry()) ?? value.customer.phone.trim()) : undefined,
        country: value.customer.country,
        locale: this.i18n.locale(),
      },
      passengers: value.passengers.map((person) => ({
        firstName: person.firstName.trim(),
        lastName: person.lastName.trim(),
        idDocType: person.idDocType,
        idDocNumber: person.idDocNumber.trim(),
      })),
      // Without billing the API issues a boleta without the buyer's data (only up to the cap).
      ...(this.billingMode() === 'none'
        ? {}
        : {
            billing: {
              docType: value.billing.docType,
              name: value.billing.docType === 'BOLETA' ? fullName(value.customer.firstName, value.customer.lastName) : value.billing.name.trim().replace(/\s+/g, ' '),
              idDocType: value.billing.idDocType,
              idDocNumber: value.billing.idDocNumber.trim(),
              address: optional(value.billing.address),
              email: value.customer.email.trim(),
            },
          }),
      paymentKind: value.paymentKind,
      acceptedLegalDocumentIds: legalIds,
      notes: optional(value.notes),
      locale: this.i18n.locale(),
      ...(attribution ? { attribution } : {}),
      ...(anonymousId ? { anonymousId } : {}),
      ...(this.token() ? { turnstileToken: this.token() as string } : {}),
    };
  }

  private async loadLegal(): Promise<void> {
    if (!this.browser) {
      return;
    }

    const result = await this.api.legalDocuments(this.i18n.locale());
    if (!result.ok) {
      this.legalFailed.set(true);
      return;
    }

    const byKind: Partial<Record<LegalKind, LegalDocument>> = {};
    for (const document of result.data.data) {
      if ((LEGAL_KINDS as readonly string[]).includes(document.kind)) {
        byKind[document.kind as LegalKind] = document;
      }
    }

    this.legal.set(byKind);
    this.legalFailed.set(LEGAL_KINDS.some((kind) => !byKind[kind]));
  }
}
