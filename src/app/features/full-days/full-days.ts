import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBus,
  lucideCheck,
  lucideChevronDown,
  lucideMinus,
  lucidePlus,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCalendar } from '@spartan-ng/helm/calendar';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import {
  BookingApi,
  type FullDayBlockDepartures,
  type PublicFullDayPlan,
} from '../../core/api/booking-api';
import {
  BookingFlow,
  holdErrorKey,
  type BookingSelection,
  type FullDaySelection,
} from '../../core/booking/booking-flow';
import { formatMoney, limaDateLine, limaTime, localDayKey } from '../../core/booking/format';
import { CatalogService } from '../../core/catalog/catalog';
import { CurrencyService } from '../../core/currency/currency';
import { Turnstile } from '../../core/forms/turnstile';
import { provideCalendarI18n } from '../../core/i18n/calendar-i18n';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { usePageMeta } from '../../core/seo/page-meta';

type Block = PublicFullDayPlan['blocks'][number];
type Departure = FullDayBlockDepartures['departures'][number];

const tomorrow = (): Date => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
};

/**
 * «Desértica Full Days»: the visitor picks a date and the party, then one tour per block of the day (morning in
 * Paracas, afternoon in Huacachina…). The API enforces the template's rules and prices the day with its
 * discount; booking holds every tour at once and goes to the usual checkout, which charges the day in one go.
 */
@Component({
  selector: 'app-full-days',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgOptimizedImage,
    NgIcon,
    TranslatePipe,
    HlmButtonImports,
    HlmCalendar,
    HlmPopoverImports,
    Turnstile,
  ],
  providers: [
    provideIcons({ lucideBus, lucideCheck, lucideChevronDown, lucideMinus, lucidePlus }),
    provideCalendarI18n(),
  ],
  templateUrl: './full-days.html',
})
export class FullDays {
  private readonly api = inject(BookingApi);
  private readonly flow = inject(BookingFlow);
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  private readonly currencies = inject(CurrencyService);
  protected readonly i18n = inject(I18nService);

  protected readonly today = new Date();
  protected readonly date = signal<Date>(tomorrow());
  protected readonly adults = signal(2);
  protected readonly children = signal(0);
  /** blockId → departureId */
  protected readonly picks = signal<Record<string, string>>({});
  protected readonly holding = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly turnstile = viewChild(Turnstile);
  protected readonly captcha = signal<string | null>(null);

  protected readonly currency = this.currencies.currency;
  protected readonly people = computed(() => this.adults() + this.children());
  protected readonly day = computed(() => localDayKey(this.date()));
  protected readonly hero = computed(
    () => this.catalog.destinationById('paracas')?.image ?? this.catalog.placeholder(),
  );

  constructor() {
    usePageMeta(() => ({
      title: this.i18n.t('fullDays.title'),
      description: this.i18n.t('fullDays.metaDescription'),
      image: this.hero(),
      breadcrumbs: [],
    }));
  }

  protected readonly plans = resource({ loader: () => this.api.fullDayPlans() });
  protected readonly plan = computed<PublicFullDayPlan | null>(() => {
    const result = this.plans.value();
    return result?.ok ? (result.data.data[0] ?? null) : null;
  });

  protected readonly availability = resource({
    params: () => {
      const plan = this.plan();
      return plan ? { slug: plan.slug, date: this.day(), currency: this.currency() } : undefined;
    },
    loader: ({ params }) => this.api.fullDayAvailability(params.slug, params.date, params.currency),
  });
  private readonly departuresByBlock = computed(() => {
    const result = this.availability.value();
    const map = new Map<string, Departure[]>();
    for (const block of result?.ok ? result.data.data : []) {
      map.set(block.blockId, block.departures);
    }
    return map;
  });

  protected readonly segments = computed(() => {
    const picks = this.picks();
    return (this.plan()?.blocks ?? [])
      .filter((b) => picks[b.id])
      .map((b) => ({ blockId: b.id, departureId: picks[b.id] }));
  });
  protected readonly quote = resource({
    params: () => {
      const plan = this.plan();
      const segments = this.segments();
      return plan && segments.length > 0
        ? {
            planSlug: plan.slug,
            currency: this.currency(),
            adults: this.adults(),
            children: this.children(),
            segments,
          }
        : undefined;
    },
    loader: ({ params }) => this.api.fullDayQuote(params),
  });
  protected readonly quoted = computed(() => {
    const result = this.quote.value();
    return result?.ok && this.segments().length > 0 ? result.data : null;
  });
  protected readonly enough = computed(
    () => this.segments().length >= (this.plan()?.minTours ?? 2),
  );

  /** The tours a block offers on the chosen day: one card per tour, at its first departure inside the block. */
  protected cards(block: Block) {
    const departures = this.departuresByBlock().get(block.id) ?? [];
    return block.tours.map((tour) => {
      const options = departures.filter(
        (d) => d.tourSlug === tour.slug && d.seatsLeft >= this.people(),
      );
      const catalogTour = this.catalog.tourById(tour.slug);
      return {
        slug: tour.slug,
        title: catalogTour ? this.i18n.t(catalogTour.titleKey) : tour.slug,
        image: catalogTour?.image ?? this.catalog.placeholder(),
        hours: tour.durationHours,
        departure: options[0] ?? null,
      };
    });
  }

  protected toggle(block: Block, departure: Departure | null): void {
    if (!departure) {
      return;
    }
    this.error.set(null);
    this.picks.update((picks) => {
      const next = { ...picks };
      if (next[block.id] === departure.departureId) {
        delete next[block.id];
      } else {
        next[block.id] = departure.departureId;
      }
      return next;
    });
  }

  protected onDate(date: Date): void {
    this.date.set(date);
    this.picks.set({});
  }

  protected step(which: 'adults' | 'children', delta: number): void {
    const target = which === 'adults' ? this.adults : this.children;
    target.set(Math.max(which === 'adults' ? 1 : 0, Math.min(20, target() + delta)));
    this.picks.set({});
  }

  /** A translation with `{name}` placeholders filled in. */
  protected fill(key: string, values: Record<string, string | number>): string {
    return Object.entries(values).reduce(
      (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
      this.i18n.t(key),
    );
  }

  protected money(cents: number): string {
    return formatMoney(cents, this.currency(), this.i18n.locale());
  }

  protected time(iso: string): string {
    return limaTime(iso, this.i18n.locale());
  }

  protected dateLine(): string {
    return limaDateLine(`${this.day()}T12:00:00-05:00`, this.i18n.locale());
  }

  protected tourTitle(slug: string): string {
    const tour = this.catalog.tourById(slug);
    return tour ? this.i18n.t(tour.titleKey) : slug;
  }

  protected tourImage(slug: string): string {
    return this.catalog.tourById(slug)?.image ?? this.catalog.placeholder();
  }

  /** The transfer into a block, shown between it and the block before. */
  protected transferInto(block: Block): Block | null {
    return block.transfer === 'NONE' ? null : block;
  }

  protected minutes(total: number | null | undefined): string {
    if (!total) {
      return '';
    }
    const h = Math.floor(total / 60);
    const m = total % 60;
    return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
  }

  protected async reserve(): Promise<void> {
    const plan = this.plan();
    const quote = this.quoted();
    if (!plan || !quote || !this.enough() || this.holding()) {
      return;
    }
    const first = quote.segments[0];
    const fullDay: FullDaySelection = {
      planSlug: plan.slug,
      tours: quote.segments.map((s) => ({
        blockId: s.blockId,
        departureId: s.departureId,
        tourSlug: s.tourSlug,
        startsAt: s.startsAt,
        tourCents: s.quote.totalCents,
        totalCents: s.quote.totalCents - s.discountCents + s.transferCents,
      })),
      toursCents: quote.toursCents,
      discountCents: quote.discountCents,
      transferCents: quote.transferCents,
    };
    const departure = this.departuresByBlock()
      .get(first.blockId)
      ?.find((d) => d.departureId === first.departureId);
    const selection: BookingSelection & { fullDay: FullDaySelection } = {
      tourSlug: first.tourSlug,
      departureId: first.departureId,
      startsAt: first.startsAt,
      meetingPoint: departure?.meetingPoint ?? null,
      currency: this.currency(),
      format: departure?.format ?? 'SHARED',
      language: departure?.language ?? this.i18n.locale(),
      adults: this.adults(),
      children: this.children(),
      quote: {
        ...first.quote,
        totalCents: quote.totalCents,
        depositCents: quote.depositCents,
        lines: [],
      },
      fullDay,
    };

    this.holding.set(true);
    this.error.set(null);
    const result = await this.flow.reserveFullDay(selection, this.captcha());
    this.holding.set(false);
    this.turnstile()?.reset();
    if (!result.ok) {
      this.error.set(holdErrorKey(result.status));
      if (result.status === 409) {
        this.availability.reload();
      }
      return;
    }
    await this.router.navigate(['/checkout']);
  }
}
