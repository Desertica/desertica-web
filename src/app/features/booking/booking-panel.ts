import { NgOptimizedImage, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideChevronDown, lucideChevronUp } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCalendar } from '@spartan-ng/helm/calendar';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmRadioGroupImports } from '@spartan-ng/helm/radio-group';
import { HlmSheetImports } from '@spartan-ng/helm/sheet';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import {
  type AvailableDeparture,
  BookingApi,
  type Currency,
  type Quote,
  type TourFormat,
} from '../../core/api/booking-api';
import { CurrencyService } from '../../core/currency/currency';
import { CartService } from '../../core/booking/cart';
import { formatPickerDate } from '../tours/detail/tour-whatsapp';
import { Turnstile } from '../../core/forms/turnstile';
import { BookingFlow, holdErrorKey, type BookingSelection } from '../../core/booking/booking-flow';
import {
  limaCardDay,
  limaDateLine,
  limaDay,
  limaTime,
  localDayKey,
  monthKey,
  formatMoney,
  depositText,
} from '../../core/booking/format';
import { PublicData } from '../../core/api/public-data';
import { CatalogService } from '../../core/catalog/catalog';
import type { CatalogTour } from '../../core/catalog/tours';
import { provideCalendarI18n } from '../../core/i18n/calendar-i18n';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { FloatingUi } from '../../core/layout/floating-ui';
import { LoadError } from '../../core/layout/load-error';
import { afterNextGsap } from '../../core/animation/gsap';
import { SmoothScroll } from '../../core/animation/smooth-scroll';

/** At or below this many seats left, the count is shown in the accent colour. */
const FEW_SEATS = 3;
/** How many of the next departures are shown as one-tap cards; the rest are in the calendar. */
const DEPARTURE_CARDS = 4;

/**
 * Online booking on the tour page (shown instead of the WhatsApp form while the booking engine is
 * on): availability and prices per currency, a quote for the group, and the seat hold that starts
 * the checkout.
 */
@Component({
  selector: 'app-booking-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgOptimizedImage,
    RouterLink,
    TranslatePipe,
    HlmButton,
    HlmCalendar,
    HlmCardImports,
    HlmFieldImports,
    HlmSkeleton,
    HlmToggleGroupImports,
    HlmPopoverImports,
    HlmLabel,
    HlmRadioGroupImports,
    HlmSheetImports,
    NgIcon,
    Turnstile,
    LoadError,
  ],
  // Here, not in app.config: the Spartan calendar would otherwise join the initial bundle.
  providers: [
    provideIcons({ lucideCheck, lucideChevronDown, lucideChevronUp }),
    provideCalendarI18n(),
  ],
  host: { class: 'block w-full' },
  template: `
    <section hlmCard class="@container" [class.border-0]="!!editing()" [class.shadow-none]="!!editing()" [class.flex-1]="!!editing()" [class.overflow-visible]="!!editing()">
      @if (!editing()) {
      <div hlmCardHeader>
        <p id="booking-from" class="font-heading text-2xl tracking-wide uppercase">
          {{ 'gallery.from' | translate: i18n.locale() }} {{ fromLabel() }}
        </p>
      </div>
      }
      <div hlmCardContent class="flex flex-col gap-6" [class.flex-1]="!!editing()" [class.overflow-visible]="!!editing()">
        @if (showTrip()) {
          <!-- Already in the cart: the panel shows what is there instead of asking everything again. -->
          <p class="flex items-center gap-2 text-sm font-medium" role="status" id="booking-in-trip">
            <ng-icon name="lucideCheck" class="text-tierra" aria-hidden="true" />
            {{ 'cart.inTrip' | translate: i18n.locale() }}
          </p>
          @for (item of inTrip(); track item.departureId) {
            <div
              class="border-border flex items-center gap-3 rounded-3xl border p-4"
              data-trip-item
            >
              <img
                [ngSrc]="tour().image"
                alt=""
                width="64"
                height="64"
                class="size-16 shrink-0 rounded-2xl object-cover"
              />
              <div class="flex min-w-0 flex-col gap-0.5 text-sm">
                <p class="font-medium first-letter:uppercase">{{ tripWhen(item) }}</p>
                <p class="text-muted-foreground">{{ tripDetails(item) }}</p>
              </div>
            </div>
          }
          <div class="flex flex-col gap-3">
            <a hlmBtn class="w-full" routerLink="/cart" id="booking-view-cart">{{
              'cart.view' | translate: i18n.locale()
            }}</a>
            <button
              hlmBtn
              type="button"
              variant="outline"
              class="w-full"
              id="booking-add-another"
              (click)="addingAnother.set(true)"
            >
              {{ 'booking.addAnotherDate' | translate: i18n.locale() }}
            </button>
          </div>
        } @else {
          @if (inTrip().length && !editing()) {
            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="sm"
              class="self-start"
              id="booking-back-to-trip"
              (click)="addingAnother.set(false)"
            >
              {{ 'booking.backToTrip' | translate: i18n.locale() }}
            </button>
          }
          <div hlmField>
            <span hlmFieldLabel id="booking-date-label">{{
              'booking.dateTime' | translate: i18n.locale()
            }}</span>
            @if (loading()) {
              <hlm-skeleton class="h-32 w-full" />
            } @else if (loadFailed()) {
              <app-load-error messageKey="booking.loadError" [canRetry]="true" (retry)="reload()" />
            } @else {
              @if (upcoming().length) {
                <!-- The next departures, one tap each; the calendar stays behind "See more dates". -->
                <hlm-radio-group
                  id="booking-departures"
                  class="grid grid-cols-2 gap-2"
                  name="booking-departure"
                  aria-labelledby="booking-date-label"
                  [value]="departureId()"
                  (valueChange)="pickDeparture($event)"
                >
                  @for (item of upcoming(); track item.departureId) {
                    <label hlmLabel [class]="cardClass" [for]="'booking-dep-' + item.departureId">
                      <hlm-radio
                        [value]="item.departureId"
                        [inputId]="'booking-dep-' + item.departureId"
                        class="sr-only"
                      />
                      <span class="flex w-full items-start justify-between gap-1">
                        <span class="text-sm font-medium first-letter:uppercase">{{
                          cardDay(item)
                        }}</span>
                        @if (item.departureId === departureId()) {
                          <ng-icon
                            name="lucideCheck"
                            class="text-primary shrink-0"
                            aria-hidden="true"
                          />
                        }
                      </span>
                      <span class="text-muted-foreground text-sm font-normal tabular-nums">
                        {{ time(item) }}
                        @if (fewSeats(item)) {
                          · <span class="text-tierra font-medium">{{ fewLabel(item) }}</span>
                        }
                      </span>
                    </label>
                  }
                </hlm-radio-group>
              }
              <hlm-popover align="start" sideOffset="5">
                <button
                  hlmBtn
                  type="button"
                  id="booking-date"
                  hlmPopoverTrigger
                  variant="outline"
                  class="max-w-full self-start"
                >
                  <span class="truncate">{{ moreDatesLabel() }}</span>
                  @if (departure(); as chosen) {
                    @if (!onCard() && fewSeats(chosen)) {
                      <span class="text-tierra font-medium">· {{ fewLabel(chosen) }}</span>
                    }
                  }
                  <ng-icon name="lucideChevronDown" class="text-muted-foreground" />
                </button>
                <hlm-popover-content class="w-auto p-2" *hlmPopoverPortal="let ctx">
                  <hlm-calendar
                    [date]="date()"
                    (dateChange)="onDate($event); ctx.close()"
                    [min]="today"
                    [max]="lastDay()"
                    [dateDisabled]="isUnavailable"
                  />
                </hlm-popover-content>
              </hlm-popover>
              @if (!hasAvailability()) {
                <p class="text-muted-foreground text-sm" role="status">
                  {{ 'booking.noAvailability' | translate: i18n.locale() }}
                </p>
              }
            }
          </div>

          @if (dayDepartures().length > 1) {
            <div hlmField>
              <span hlmFieldLabel id="booking-time-label">{{
                'booking.departures' | translate: i18n.locale()
              }}</span>
              <hlm-toggle-group
                type="single"
                variant="outline"
                class="flex-wrap"
                [value]="departureId() ?? ''"
                (valueChange)="onDeparture($event)"
                aria-labelledby="booking-time-label"
              >
                @for (departure of dayDepartures(); track departure.departureId) {
                  <button hlmToggleGroupItem type="button" [value]="departure.departureId">
                    {{ time(departure) }}
                  </button>
                }
              </hlm-toggle-group>
            </div>
          }

          <div class="flex flex-wrap gap-x-3 gap-y-6">
            @if (languages().length) {
              <div hlmField class="w-auto">
                <span hlmFieldLabel id="booking-language-label">{{
                  'tour.language' | translate: i18n.locale()
                }}</span>
                <hlm-toggle-group
                  type="single"
                  variant="outline"
                  class="flex-wrap"
                  [value]="language()"
                  (valueChange)="onLanguage($event)"
                  aria-labelledby="booking-language-label"
                >
                  @for (code of languages(); track code) {
                    <button hlmToggleGroupItem type="button" [value]="code">
                      {{ 'lang.' + code | translate: i18n.locale() }}
                    </button>
                  }
                </hlm-toggle-group>
              </div>
            }
            @if (showFormat()) {
              <div hlmField class="w-auto">
                <span hlmFieldLabel id="booking-format-label">{{
                  'tour.format' | translate: i18n.locale()
                }}</span>
                <hlm-toggle-group
                  type="single"
                  variant="outline"
                  class="flex-wrap"
                  [value]="format()"
                  (valueChange)="onFormat($event)"
                  aria-labelledby="booking-format-label"
                >
                  <button hlmToggleGroupItem type="button" value="SHARED">
                    {{ 'tour.shared' | translate: i18n.locale() }}
                  </button>
                  <button hlmToggleGroupItem type="button" value="PRIVATE">
                    {{ 'tour.private' | translate: i18n.locale() }}
                  </button>
                </hlm-toggle-group>
              </div>
            }
          </div>

          <div hlmField>
            <span hlmFieldLabel id="booking-people-label">{{
              'tour.people' | translate: i18n.locale()
            }}</span>
            <div class="flex flex-col gap-2" role="group" aria-labelledby="booking-people-label">
              <div class="flex items-center justify-between gap-3">
                <span class="text-sm" id="booking-adults-label">{{
                  'tour.adultsAge' | translate: i18n.locale()
                }}</span>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    hlmBtn
                    size="icon-sm"
                    variant="outline"
                    [disabled]="adults() <= rules.adultsMin"
                    (click)="bump('adults', -1)"
                    [attr.aria-label]="
                      ('booking.fewer' | translate: i18n.locale()) +
                      ': ' +
                      ('tour.adultsAge' | translate: i18n.locale())
                    "
                  >
                    −
                  </button>
                  <span
                    class="w-6 text-center tabular-nums"
                    id="booking-adults"
                    aria-live="polite"
                    >{{ adults() }}</span
                  >
                  <button
                    type="button"
                    hlmBtn
                    size="icon-sm"
                    variant="outline"
                    [disabled]="!canAdd()"
                    (click)="bump('adults', 1)"
                    [attr.aria-label]="
                      ('booking.more' | translate: i18n.locale()) +
                      ': ' +
                      ('tour.adultsAge' | translate: i18n.locale())
                    "
                  >
                    +
                  </button>
                </div>
              </div>
              <div class="flex items-center justify-between gap-3">
                <span class="text-sm" id="booking-children-label">{{
                  'tour.childrenAge' | translate: i18n.locale()
                }}</span>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    hlmBtn
                    size="icon-sm"
                    variant="outline"
                    [disabled]="children() <= rules.childrenMin"
                    (click)="bump('children', -1)"
                    [attr.aria-label]="
                      ('booking.fewer' | translate: i18n.locale()) +
                      ': ' +
                      ('tour.childrenAge' | translate: i18n.locale())
                    "
                  >
                    −
                  </button>
                  <span
                    class="w-6 text-center tabular-nums"
                    id="booking-children"
                    aria-live="polite"
                    >{{ children() }}</span
                  >
                  <button
                    type="button"
                    hlmBtn
                    size="icon-sm"
                    variant="outline"
                    [disabled]="!canAdd()"
                    (click)="bump('children', 1)"
                    [attr.aria-label]="
                      ('booking.more' | translate: i18n.locale()) +
                      ': ' +
                      ('tour.childrenAge' | translate: i18n.locale())
                    "
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- While editing in the side sheet, the total and the save button stay pinned at its bottom. -->
          <div
            [class]="
              editing()
                ? 'bg-popover border-border sticky bottom-0 z-10 mt-auto -mx-6 -mb-6 flex flex-col gap-3 border-t px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]'
                : 'contents'
            "
          >
          @if (quote(); as current) {
            <!-- How much to pay now is chosen once, in the checkout; here the total and two reasons to book. -->
            <div class="flex flex-col gap-1" id="booking-quote">
              <p class="flex items-baseline justify-between gap-3">
                <span class="text-sm">{{ 'booking.total' | translate: i18n.locale() }}</span>
                <span class="font-medium tabular-nums" id="booking-total"
                  >{{ money(current.totalCents, current.currency)
                  }}<span class="text-muted-foreground" aria-hidden="true">*</span></span
                >
              </p>
              <ul class="mt-1 flex flex-col gap-1 text-sm" id="booking-perks">
                @if (current.depositCents > 0) {
                  <li class="flex items-start gap-2" id="booking-deposit">
                    <ng-icon name="lucideCheck" class="text-tierra mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{{ deposit('booking.depositPerk', current) }}</span>
                  </li>
                }
                @if (!editing()) {
                  <li class="flex items-start gap-2" id="booking-date-change">
                    <ng-icon name="lucideCheck" class="text-tierra mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{{ 'booking.dateChangePerk' | translate: i18n.locale() }}</span>
                  </li>
                }
              </ul>
              <p class="text-muted-foreground text-xs" id="booking-tax-note">
                <span aria-hidden="true">(*) </span
                >{{ 'booking.taxIncluded' | translate: i18n.locale() }}
              </p>
            </div>
          } @else if (quoting()) {
            <hlm-skeleton class="h-24 w-full" />
          } @else if (quoteFailed()) {
            <app-load-error messageKey="booking.quoteError" />
          }

          @if (reserveError(); as key) {
            <p class="text-destructive text-sm" role="alert" id="booking-error">
              {{ key | translate: i18n.locale() }}
            </p>
          }

          @if (editing()) {
            <div class="flex flex-col gap-3">
              @if (holdOnSave()) {
                <app-turnstile (tokenChange)="captcha.set($event)" />
              }
              <button
                hlmBtn
                type="button"
                class="w-full"
                id="booking-save"
                [disabled]="!quote() || holding() || (holdOnSave() && captchaRequired() && !captcha())"
                (click)="save()"
              >
                {{ (holding() ? 'booking.holding' : 'booking.saveChange') | translate: i18n.locale() }}
              </button>
            </div>
          }
          </div>
          @if (!editing()) {
          <div class="flex flex-col gap-3">
            <app-turnstile (tokenChange)="captcha.set($event)" />
            <button
              hlmBtn
              type="button"
              class="w-full"
              id="booking-continue"
              [disabled]="!quote() || holding() || (captchaRequired() && !captcha())"
              (click)="reserve()"
            >
              {{ (holding() ? 'booking.holding' : 'tour.book') | translate: i18n.locale() }}
            </button>
            <button
              hlmBtn
              type="button"
              variant="outline"
              class="w-full"
              id="booking-add"
              [disabled]="!quote()"
              (click)="addToCart()"
            >
              {{ (inCartDeparture() ? 'cart.update' : 'cart.add') | translate: i18n.locale() }}
            </button>
          </div>
          }
        }
      </div>
    </section>

    <!-- Phones and tablets: moved to <body> once in the browser (the smooth scroller's transform breaks "fixed"); shown while the panel is off screen. -->
    @if (!editing()) {
    <div #bar class="lg:hidden">
      @if (barReady() && !panelInView() && hasAvailability()) {
        <div
          id="booking-bar"
          class="bg-background/95 border-border fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md"
        >
          @if (showTrip()) {
            <p class="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">
              <ng-icon name="lucideCheck" class="text-tierra shrink-0" aria-hidden="true" />
              <span class="truncate">{{ 'cart.inTrip' | translate: i18n.locale() }}</span>
            </p>
            <a hlmBtn size="lg" routerLink="/cart" id="booking-bar-cart">{{
              'cart.view' | translate: i18n.locale()
            }}</a>
          } @else if (quote(); as current) {
            <hlm-sheet side="bottom" #summary="hlmSheet" class="self-stretch">
              <button
                hlmBtn
                hlmSheetTrigger
                side="bottom"
                type="button"
                variant="outline"
                size="lg"
                class="h-full"
                id="booking-bar-summary"
              >
                {{ 'booking.summary' | translate: i18n.locale() }}
                <ng-icon name="lucideChevronUp" aria-hidden="true" />
              </button>
              <hlm-sheet-content
                *hlmSheetPortal
                class="rounded-t-3xl"
                [closeLabel]="'a11y.closeSummary' | translate: i18n.locale()"
              >
                <hlm-sheet-header>
                  <h2 hlmSheetTitle>{{ 'booking.summaryTitle' | translate: i18n.locale() }}</h2>
                  <p hlmSheetDescription class="sr-only">
                    {{ tour().titleKey | translate: i18n.locale() }}
                  </p>
                </hlm-sheet-header>
                <div
                  class="flex flex-col gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
                  id="booking-summary"
                >
                  <div class="flex items-center gap-3">
                    <img
                      [ngSrc]="tour().image"
                      alt=""
                      width="64"
                      height="64"
                      class="size-16 shrink-0 rounded-2xl object-cover"
                    />
                    <div class="flex min-w-0 flex-col gap-0.5 text-sm">
                      <p class="font-medium">{{ tour().titleKey | translate: i18n.locale() }}</p>
                      <p class="text-muted-foreground">{{ addedLine() }}</p>
                    </div>
                  </div>
                  <p class="text-muted-foreground text-xs">
                    {{ 'booking.taxIncluded' | translate: i18n.locale() }}
                  </p>
                  <div class="grid grid-cols-2 gap-2">
                    <button
                      hlmBtn
                      type="button"
                      variant="outline"
                      size="lg"
                      (click)="summary.close(); showPanel()"
                    >
                      {{ 'booking.change' | translate: i18n.locale() }}
                    </button>
                    <button
                      hlmBtn
                      type="button"
                      size="lg"
                      [disabled]="holding()"
                      (click)="summary.close(); barReserve()"
                    >
                      {{ 'tour.book' | translate: i18n.locale() }}
                    </button>
                  </div>
                </div>
              </hlm-sheet-content>
            </hlm-sheet>
            <button
              hlmBtn
              type="button"
              size="lg"
              class="h-auto min-h-10 flex-1 flex-col gap-0 py-1.5"
              id="booking-bar-book"
              [disabled]="holding()"
              (click)="barReserve()"
            >
              <span>{{
                holding()
                  ? ('booking.holding' | translate: i18n.locale())
                  : ('tour.book' | translate: i18n.locale()) +
                    ' ' +
                    money(current.totalCents, current.currency)
              }}</span>
              @if (!holding() && current.depositCents > 0) {
                <span class="text-[0.7rem] font-normal tracking-normal normal-case opacity-90" id="booking-bar-deposit">{{
                  deposit('booking.depositToday', current)
                }}</span>
              }
            </button>
          } @else {
            <p class="font-heading min-w-0 flex-1 truncate text-lg tracking-wide uppercase">
              {{ 'gallery.from' | translate: i18n.locale() }} {{ fromLabel() }}
            </p>
            <button hlmBtn type="button" size="lg" id="booking-bar-book" (click)="showPanel()">
              {{ 'tour.book' | translate: i18n.locale() }}
            </button>
          }
        </div>
      }
    </div>
    }
  `,
})
export class BookingPanel {
  private readonly api = inject(BookingApi);
  private readonly flow = inject(BookingFlow);
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private availabilityRun = 0;
  private quoteRun = 0;

  readonly tour = input.required<CatalogTour>();
  /** Changing an item already chosen (cart or checkout): the form starts from it and its one button saves the change. */
  readonly editing = input<BookingSelection | null>(null);
  /** In the checkout the change holds the new seats (the old hold is released only once the new one is in). */
  readonly holdOnSave = input(false);
  /** `previous`: the departure the item had, so the cart can replace it in place. */
  readonly saved = output<{ previous: string; next: BookingSelection }>();

  protected readonly i18n = inject(I18nService);
  /** Limits from the booking system (`/public/booking-rules`), starting party from the CMS. */
  protected get rules() {
    return this.catalog.booking();
  }
  protected readonly today = new Date();

  // The header switcher and this toggle are the same choice.
  private readonly cart = inject(CartService);
  /** This tour's items in the cart: while there are any, the panel shows them instead of the form. */
  protected readonly inTrip = computed(() =>
    this.cart.items().filter((item) => item.tourSlug === this.tour().id),
  );
  /** "Add another date" opens the form again under the items already in the trip. */
  protected readonly addingAnother = signal(false);
  protected readonly showTrip = computed(
    () => !this.editing() && this.inTrip().length > 0 && !this.addingAnother(),
  );
  /** The picked departure is already in the cart: adding it replaces it (`CartService.add`), so the button says "update". */
  protected readonly inCartDeparture = computed(() =>
    this.inTrip().some((item) => item.departureId === this.departureId()),
  );
  private readonly currencyChoice = inject(CurrencyService);
  protected readonly currency = this.currencyChoice.currency;
  protected readonly format = signal<TourFormat>('SHARED');
  protected readonly language = signal<string>('es');
  protected readonly adults = signal(this.rules.adultsDefault);
  protected readonly children = signal(this.rules.childrenDefault);
  protected readonly date = signal<Date | undefined>(undefined);
  protected readonly departureId = signal<string | null>(null);

  protected readonly departures = signal<readonly AvailableDeparture[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly quote = signal<Quote | null>(null);
  protected readonly quoting = signal(false);
  protected readonly quoteFailed = signal(false);
  protected readonly holding = signal(false);
  /** Lowest adult price among the loaded departures, as on the tour cards (US$ 45). */
  protected readonly fromLabel = computed(() => {
    const prices = this.departures().map((d) => d.price.adultCents);
    return prices.length ? this.money(Math.min(...prices), this.currency()) : '';
  });
  private readonly turnstile = viewChild(Turnstile);
  /** The API holds seats only with a solved Turnstile challenge when the site key is configured. */
  protected readonly captchaRequired = computed(() => this.turnstile()?.enabled === true);
  protected readonly captcha = signal<string | null>(null);
  protected readonly reserveError = signal<string | null>(null);

  private readonly publicData = inject(PublicData);
  /** Languages and format of the tour in the booking system; a filter without options is not shown. */
  private readonly apiTour = computed(() => this.publicData.tour(this.tour().id));
  protected readonly languages = computed(() => this.apiTour()?.languages ?? []);
  protected readonly showFormat = computed(() => this.apiTour()?.format === 'BOTH');
  private readonly byDay = computed(() => {
    const days = new Map<string, AvailableDeparture[]>();
    for (const departure of this.departures()) {
      const key = limaDay(departure.startsAt);
      days.set(key, [...(days.get(key) ?? []), departure]);
    }

    return days;
  });
  protected readonly hasAvailability = computed(() => this.byDay().size > 0);
  protected readonly dayDepartures = computed(() => {
    const date = this.date();
    return date ? (this.byDay().get(localDayKey(date)) ?? []) : [];
  });
  protected readonly departure = computed(
    () => this.departures().find((item) => item.departureId === this.departureId()) ?? null,
  );
  protected readonly lastDay = computed(() => {
    const last = new Date(
      this.today.getFullYear(),
      this.today.getMonth() + this.rules.availabilityMonths,
      0,
    );
    return last;
  });
  protected readonly canAdd = computed(() => {
    const party = this.adults() + this.children();
    const seats = this.departure()?.seatsLeft ?? this.rules.peopleMax;
    return party < Math.min(this.rules.peopleMax, seats);
  });

  /** The next departures, soonest first, as cards. */
  protected readonly upcoming = computed(() =>
    [...this.departures()]
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, DEPARTURE_CARDS),
  );
  /** A departure card: the whole card is the radio; the picked one gets the primary border and a check. */
  protected readonly cardClass =
    'border-border hover:bg-muted flex cursor-pointer flex-col items-start gap-0.5 rounded-3xl border px-4 py-3 [&:has([data-checked=true])]:border-primary [&:has([data-checked=true])]:bg-primary/10 [&:has(:focus-visible)]:ring-3 [&:has(:focus-visible)]:ring-ring/30';
  /** The mobile bar waits for the browser (it lives in <body>) and hides while the panel itself is on screen. */
  protected readonly barReady = signal(false);
  protected readonly panelInView = signal(false);
  private readonly bar = viewChild<ElementRef<HTMLElement>>('bar');
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly smooth = inject(SmoothScroll);

  protected readonly isUnavailable = (date: Date): boolean => !this.byDay().has(localDayKey(date));

  constructor() {
    this.hideWhatsappWhileVisible();
    this.followScroll();

    effect(() => {
      const locale = this.i18n.locale();
      const options = this.languages();
      const offer = this.apiTour()?.format;
      const editing = this.editing();
      untracked(() => {
        if (editing) {
          this.language.set(editing.language);
          this.format.set(editing.format);
          return;
        }

        this.language.set(options.includes(locale) ? locale : (options[0] ?? locale));
        this.format.set(offer === 'PRIVATE' ? 'PRIVATE' : 'SHARED');
      });
    });

    effect(() => {
      // The item being changed: its party, day and departure are picked from the start.
      const editing = this.editing();
      if (!editing) {
        return;
      }

      untracked(() => {
        const [year, month, day] = limaDay(editing.startsAt).split('-').map(Number);
        this.adults.set(editing.adults);
        this.children.set(editing.children);
        this.date.set(new Date(year!, month! - 1, day!));
        this.departureId.set(editing.departureId);
      });
    });

    effect(() => {
      // Availability depends on the tour, currency, format and language.
      const slug = this.tour().id;
      const currency = this.currency();
      const format = this.format();
      const language = this.language();
      untracked(() => void this.loadAvailability(slug, currency, format, language));
    });

    effect(() => {
      const departure = this.departure();
      const adults = this.adults();
      const children = this.children();
      const currency = this.currency();
      untracked(() => void this.loadQuote(departure, adults, children, currency));
    });
  }

  /** The floating WhatsApp button would sit on top of the panel's buttons, so it steps aside while it would cover them. */
  /**
   * Desktop: the card follows the scroll inside its column (the page stretches the column over the whole row). CSS
   * `sticky` does nothing here because the smooth scroller moves the page with a transform, so the card is shifted
   * with `y` as the page scrolls. A card that fits stays under the header; a taller one scrolls until its bottom shows
   * and stays there. Either way it keeps clear of the floating WhatsApp button.
   */
  private followScroll(): void {
    let cancelled = false;
    inject(DestroyRef).onDestroy(() => (cancelled = true));
    afterNextGsap(
      (gsap, { ScrollTrigger }) => {
        let ctx: { revert: () => void } | undefined;
        void this.smooth.whenReady().then(() => {
          const host = this.host.nativeElement;
          const column = host.parentElement;
          if (cancelled || !column || this.editing()) {
            return;
          }

          ctx = gsap.context(() => {
            gsap.matchMedia().add('(min-width: 1024px)', () => {
              // Looked up each time: hydration can swap the inner nodes.
              const card = (): Element | null => host.firstElementChild;
              const rem = (): number =>
                parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
              const top = (): number =>
                (parseFloat(
                  getComputedStyle(document.documentElement).getPropertyValue('--header-h'),
                ) || 0) *
                  rem() +
                1.5 * rem();
              // Room for the WhatsApp button (bottom-6, size-14) under the card.
              const bottom = (): number => 6.5 * rem();
              const fits = (): boolean =>
                host.offsetHeight + top() + bottom() <= window.innerHeight;
              const travel = (): number => Math.max(0, column.offsetHeight - host.offsetHeight);
              const trigger = ScrollTrigger.create({
                trigger: host,
                start: () =>
                  fits()
                    ? `top top+=${top()}`
                    : `top+=${host.offsetHeight + bottom() - window.innerHeight} top`,
                end: () => `+=${travel()}`,
                invalidateOnRefresh: true,
                onUpdate: (self) => gsap.set(card(), { y: self.progress * travel() }),
                onRefresh: (self) => gsap.set(card(), { y: self.progress * travel() }),
              });
              // The card grows and shrinks (date picked, item added): measure again.
              const resize = new ResizeObserver(() => ScrollTrigger.refresh());
              resize.observe(host);
              return () => {
                resize.disconnect();
                trigger.kill();
                gsap.set(card(), { clearProps: 'transform' });
              };
            });
          }, host);
        });
        return { revert: () => ctx?.revert() };
      },
      { morphSvg: false },
    );
  }

  private hideWhatsappWhileVisible(): void {
    const floating = inject(FloatingUi);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const bar = this.bar()?.nativeElement;
      if (!bar) {
        return;
      }

      document.body.appendChild(bar);
      floating.bottomBar.set(true);
      this.barReady.set(true);
      destroyRef.onDestroy(() => {
        bar.remove();
        floating.bottomBar.set(false);
      });
      if (typeof IntersectionObserver === 'undefined') {
        return;
      }

      // The host, not its <section>: hydration can swap the inner nodes, and the bar no longer lives inside it.
      const panel = this.host.nativeElement;
      const phone = window.matchMedia('(max-width: 1023px)');
      // Phones and tablets: the button steps aside while any of the panel shows. Desktop: only while the panel
      // reaches the bottom strip where the button floats (it would cover "Add to cart").
      let inView = false;
      let inButtonZone = false;
      const update = (): void => floating.whatsappHidden.set(phone.matches ? inView : inButtonZone);
      const observer = new IntersectionObserver(([entry]) => {
        inView = !!entry?.isIntersecting;
        this.panelInView.set(inView);
        update();
      });
      const zone = new IntersectionObserver(
        ([entry]) => {
          inButtonZone = !!entry?.isIntersecting;
          update();
        },
        { rootMargin: '-85% 0px 0px 0px' },
      );
      observer.observe(panel);
      zone.observe(panel);
      phone.addEventListener('change', update);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        zone.disconnect();
        phone.removeEventListener('change', update);
        floating.whatsappHidden.set(false);
      });
    });
  }

  protected showPanel(): void {
    this.smooth.scrollToElement(this.host.nativeElement);
  }

  /** The bar's button books straight away; when the panel still needs something (captcha, an error to read), it goes there instead. */
  protected async barReserve(): Promise<void> {
    if (!this.quote() || (this.captchaRequired() && !this.captcha())) {
      this.showPanel();
      return;
    }

    await this.reserve();
    if (this.reserveError()) {
      this.showPanel();
    }
  }

  protected pickDeparture(value: unknown): void {
    const picked = this.departures().find((item) => item.departureId === value);
    if (picked) {
      const [year, month, day] = limaDay(picked.startsAt).split('-').map(Number);
      this.date.set(new Date(year!, month! - 1, day!));
      this.onDeparture(picked.departureId);
    }
  }

  /** `mar 15 dic` in the business time zone. */
  protected cardDay(departure: AvailableDeparture): string {
    return limaCardDay(departure.startsAt, this.i18n.locale());
  }

  protected fewLabel(departure: AvailableDeparture): string {
    return this.i18n.t('booking.fewLeft').replace('{count}', String(departure.seatsLeft));
  }

  /** The calendar button names the day picked there, unless that departure already shows as a card. */
  protected moreDatesLabel(): string {
    const chosen = this.departure();
    if (!this.date() || this.onCard()) {
      return this.i18n.t('booking.moreDates');
    }

    return chosen ? `${this.dateLabel()} · ${this.time(chosen)}` : this.dateLabel();
  }

  /** The picked departure is one of the cards (so the calendar button needs not repeat it). */
  protected onCard(): boolean {
    const id = this.departureId();
    return id !== null && this.upcoming().some((item) => item.departureId === id);
  }

  protected reload(): void {
    void this.loadAvailability(this.tour().id, this.currency(), this.format(), this.language());
  }

  protected onLanguage(value: unknown): void {
    if (typeof value === 'string' && value) {
      this.language.set(value);
    }
  }

  protected onFormat(value: unknown): void {
    if (value === 'SHARED' || value === 'PRIVATE') {
      this.format.set(value);
    }
  }

  protected onDate(value: Date | undefined): void {
    this.date.set(value);
    this.reserveError.set(null);
    const options = value ? (this.byDay().get(localDayKey(value)) ?? []) : [];
    this.departureId.set(options.length === 1 ? (options[0]?.departureId ?? null) : null);
  }

  protected onDeparture(value: unknown): void {
    this.departureId.set(typeof value === 'string' && value ? value : null);
    this.reserveError.set(null);
  }

  protected bump(kind: 'adults' | 'children', delta: 1 | -1): void {
    const target = kind === 'adults' ? this.adults : this.children;
    const minimum = kind === 'adults' ? this.rules.adultsMin : this.rules.childrenMin;
    const next = target() + delta;
    if (next < minimum || (delta > 0 && !this.canAdd())) {
      return;
    }

    target.set(next);
  }

  protected time(departure: AvailableDeparture): string {
    return limaTime(departure.startsAt, this.i18n.locale());
  }

  /** A deposit sentence of `quote`, with its percent, today's amount and the rest. */
  protected deposit(
    key: string,
    quote: { totalCents: number; depositCents: number; currency: string },
  ): string {
    return depositText(this.i18n.t(key), quote.totalCents, quote.depositCents, (cents) =>
      this.money(cents, quote.currency),
    );
  }


  protected dateLabel(): string {
    const date = this.date();
    return date ? formatPickerDate(date) : this.i18n.t('tour.date');
  }

  protected peopleSummary(adults = this.adults(), children = this.children()): string {
    const adultPart = `${adults} ${this.i18n.t(adults === 1 ? 'tour.adult' : 'tour.adults')}`;
    return children === 0
      ? adultPart
      : `${adultPart} · ${children} ${this.i18n.t(children === 1 ? 'tour.child' : 'tour.children')}`;
  }

  protected money(cents: number, currency: string): string {
    return formatMoney(cents, currency, this.i18n.locale());
  }

  /** `martes, 1 de diciembre de 2026 · 09:00` for an item already in the trip. */
  protected tripWhen(item: BookingSelection): string {
    return `${limaDateLine(item.startsAt, this.i18n.locale())} · ${limaTime(item.startsAt, this.i18n.locale())}`;
  }

  /** `1 adulto · Grupo · Español · US$ 45` for an item already in the trip. */
  protected tripDetails(item: BookingSelection): string {
    return [
      this.peopleSummary(item.adults, item.children),
      this.i18n.t(item.format === 'PRIVATE' ? 'tour.private' : 'tour.shared'),
      this.i18n.t(`lang.${item.language}`),
      this.money(item.quote.totalCents, item.currency),
    ].join(' · ');
  }

  protected priceLabel(departure: AvailableDeparture): string {
    const price = departure.price;
    const suffix = price.unit === 'PER_GROUP' ? 'booking.perGroup' : 'booking.perPerson';
    const amount =
      price.unit === 'PER_GROUP' ? (price.groupCents ?? price.adultCents) : price.adultCents;
    return `${this.money(amount, price.currency)} ${this.i18n.t(suffix)}`;
  }

  /** Few seats left: the count turns to the terracotta accent to nudge the visitor, never red (it is not an error). */
  protected fewSeats(departure: AvailableDeparture): boolean {
    return departure.seatsLeft <= FEW_SEATS;
  }

  protected seatsLabel(departure: AvailableDeparture): string {
    return this.i18n.t('booking.seatsLeft').replace('{count}', String(departure.seatsLeft));
  }

  /** What the visitor picked, or `null` while there is no departure or quote. */
  private selection(): BookingSelection | null {
    const departure = this.departure();
    const quote = this.quote();
    if (!departure || !quote) {
      return null;
    }

    return {
      tourSlug: this.tour().id,
      departureId: departure.departureId,
      startsAt: departure.startsAt,
      meetingPoint: departure.meetingPoint ?? null,
      currency: this.currency(),
      format: departure.format,
      language: departure.language,
      adults: this.adults(),
      children: this.children(),
      quote,
    };
  }

  /** `15/12/2026 · 09:00 · 2 adultos · US$ 90` in the summary sheet of the mobile bar. */
  protected addedLine(): string {
    const departure = this.departure();
    const quote = this.quote();
    return departure && quote
      ? [
          this.dateLabel(),
          this.time(departure),
          this.peopleSummary(),
          this.money(quote.totalCents, quote.currency),
        ].join(' · ')
      : '';
  }

  protected addToCart(): void {
    const selection = this.selection();
    if (selection) {
      this.cart.add(selection);
      this.addingAnother.set(false);
    }
  }

  protected async reserve(): Promise<void> {
    const selection = this.selection();
    if (!selection || this.holding()) {
      return;
    }

    this.holding.set(true);
    this.reserveError.set(null);
    const result = await this.flow.reserve(selection, this.captcha());
    this.holding.set(false);
    // The token is single-use: the next attempt needs a new one.
    this.turnstile()?.reset();

    if (!result.ok) {
      this.reserveError.set(holdErrorKey(result.status));
      if (result.status === 409) {
        this.reload();
      }

      return;
    }

    // Also in the cart: leaving the checkout does not lose the tour.
    this.cart.add(selection);
    await this.router.navigateByUrl('/checkout');
  }

  /** Saves the change of an item already chosen; in the checkout it first holds the new seats. */
  protected async save(): Promise<void> {
    const selection = this.selection();
    const editing = this.editing();
    if (!selection || !editing || this.holding()) {
      return;
    }

    if (this.holdOnSave()) {
      this.holding.set(true);
      this.reserveError.set(null);
      const result = await this.flow.reserve(selection, this.captcha());
      this.holding.set(false);
      this.turnstile()?.reset();
      if (!result.ok) {
        this.reserveError.set(holdErrorKey(result.status));
        if (result.status === 409) {
          this.reload();
        }

        return;
      }
    }

    this.saved.emit({
      previous: editing.departureId,
      next: { ...selection, paymentKind: editing.paymentKind },
    });
  }

  private async loadAvailability(
    slug: string,
    currency: Currency,
    format: TourFormat,
    language: string,
  ): Promise<void> {
    if (!this.browser) {
      return;
    }

    const run = ++this.availabilityRun;
    this.loading.set(true);
    this.loadFailed.set(false);
    const now = new Date();
    const results = await Promise.all(
      Array.from({ length: this.rules.availabilityMonths }, (_, offset) =>
        this.api.availability(slug, {
          month: monthKey(now, offset),
          currency,
          language,
          format,
        }),
      ),
    );
    if (run !== this.availabilityRun) {
      return;
    }

    this.loading.set(false);
    if (results.every((result) => !result.ok)) {
      this.loadFailed.set(true);
      this.departures.set([]);
      return;
    }

    const found = results.flatMap((result) => (result.ok ? result.data.data : []));
    this.departures.set(found);
    const selected = this.departureId();
    if (selected && !found.some((item) => item.departureId === selected)) {
      this.departureId.set(null);
      this.date.set(undefined);
    }
  }

  private async loadQuote(
    departure: AvailableDeparture | null,
    adults: number,
    children: number,
    currency: Currency,
  ): Promise<void> {
    const run = ++this.quoteRun;
    this.quote.set(null);
    this.quoteFailed.set(false);
    if (!this.browser || !departure || departure.price.currency !== currency) {
      this.quoting.set(false);
      return;
    }

    this.quoting.set(true);
    const result = await this.api.quote({
      departureId: departure.departureId,
      adults,
      children,
      currency,
    });
    if (run !== this.quoteRun) {
      return;
    }

    this.quoting.set(false);
    if (result.ok) {
      this.quote.set(result.data);
    } else {
      this.quoteFailed.set(true);
    }
  }
}
