import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import {
  BookingApi,
  type ApiResult,
  type Currency,
  type CreateFullDayBooking,
  type CreatePublicBooking,
  type FullDayQuote,
  type Hold,
  type Quote,
  type TourFormat,
} from '../api/booking-api';

/** What the visitor picked on the tour page, ready to become a booking. */
export type BookingSelection = {
  tourSlug: string;
  departureId: string;
  startsAt: string;
  meetingPoint: string | null;
  currency: Currency;
  format: TourFormat;
  language: string;
  adults: number;
  children: number;
  quote: Quote;
  /** Chosen on the tour page; the checkout starts with it. */
  paymentKind?: 'FULL' | 'DEPOSIT';
  /**
   * A Desértica Full Day: several tours on one day, booked and paid together. The fields above describe the
   * first tour; `quote` holds the day's totals.
   */
  fullDay?: FullDaySelection;
};

export type FullDayTour = {
  blockId: string;
  departureId: string;
  tourSlug: string;
  startsAt: string;
  /** This tour's price before the day's discount. */
  tourCents: number;
  /** This tour's price with its share of the discount and transfers. */
  totalCents: number;
  holdToken?: string;
};

export type FullDaySelection = {
  planSlug: string;
  tours: FullDayTour[];
  toursCents: number;
  discountCents: number;
  transferCents: number;
};

/**
 * The selection for a quoted full day, as the cart and the checkout keep it: the first tour leads (its departure
 * details are passed when known) and `quote` carries the day's total and deposit.
 */
export function fullDaySelection(
  planSlug: string,
  quote: FullDayQuote,
  party: { adults: number; children: number },
  first: { meetingPoint?: string | null; format?: TourFormat; language: string },
): BookingSelection & { fullDay: FullDaySelection } {
  const lead = quote.segments[0]!;
  return {
    tourSlug: lead.tourSlug,
    departureId: lead.departureId,
    startsAt: lead.startsAt,
    meetingPoint: first.meetingPoint ?? null,
    currency: quote.currency,
    format: first.format ?? 'SHARED',
    language: first.language,
    adults: party.adults,
    children: party.children,
    quote: {
      ...lead.quote,
      totalCents: quote.totalCents,
      depositCents: quote.depositCents,
      lines: [],
    },
    fullDay: {
      planSlug,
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
    },
  };
}

/** The full-day booking request: the checkout's booking body with one hold per tour instead of one. */
export function fullDayBooking(
  body: CreatePublicBooking,
  day: FullDaySelection,
): CreateFullDayBooking {
  const { holdToken: _single, ...rest } = body;
  return {
    ...rest,
    planSlug: day.planSlug,
    segments: day.tours.map((t) => ({ blockId: t.blockId, holdToken: t.holdToken ?? '' })),
  };
}

/** Message key for a failed seat hold, shared by the tour page and the cart. */
export const holdErrorKey = (status: number): string =>
  status === 409
    ? 'booking.errorSeats'
    : status === 429
      ? 'booking.errorBusy'
      : 'booking.errorGeneric';

/** Kept for the rest of the visit so a reload on the payment or booking page still works. */
export type RememberedBooking = { accessToken: string };

const CHECKOUT_KEY = 'desertica-checkout';
const BOOKING_KEY = 'desertica-booking:';
/** The booking created in this tab and not paid yet, so a reload of the checkout can lead back to its payment. */
const UNPAID_KEY = 'desertica-unpaid';

type StoredCheckout = { selection: BookingSelection; hold: Hold };

/**
 * State of the checkout: the chosen departure, the seat hold and its countdown, and the access
 * tokens of bookings created in this browser tab. Everything lives in sessionStorage, so it ends
 * with the tab and never reaches the server except through the API calls themselves.
 */
@Injectable({ providedIn: 'root' })
export class BookingFlow {
  private readonly api = inject(BookingApi);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly clock = signal(Date.now());
  private timer: ReturnType<typeof setInterval> | null = null;
  private restored = false;

  readonly selection = signal<BookingSelection | null>(null);
  readonly hold = signal<Hold | null>(null);
  readonly secondsLeft = computed(() => {
    const hold = this.hold();
    return hold ? Math.max(0, Math.ceil((Date.parse(hold.expiresAt) - this.clock()) / 1000)) : 0;
  });
  readonly expired = computed(() => this.hold() !== null && this.secondsLeft() === 0);

  /** Reads a saved checkout (browser only, once). A hold that already ran out is dropped. */
  restore(): void {
    if (!this.browser || this.restored) {
      return;
    }

    this.restored = true;
    const stored = this.read<StoredCheckout>(CHECKOUT_KEY);
    if (stored?.selection && stored.hold && Date.parse(stored.hold.expiresAt) > Date.now()) {
      this.selection.set(stored.selection);
      this.hold.set(stored.hold);
      this.startClock();
    } else {
      this.write(CHECKOUT_KEY, null);
    }
  }

  /** Holds the seats for `selection`, releasing any hold from an earlier choice first. */
  /** `turnstileToken`: the solved challenge when Turnstile is configured; the API refuses the hold without it. */
  async reserve(
    selection: BookingSelection,
    turnstileToken?: string | null,
  ): Promise<ApiResult<Hold>> {
    const previous = this.hold();
    const result = await this.api.createHold({
      departureId: selection.departureId,
      seats: selection.adults + selection.children,
      ...(turnstileToken ? { turnstileToken } : {}),
    });
    if (!result.ok) {
      return result;
    }

    if (previous) {
      void this.api.releaseHold(previous.token);
    }

    this.selection.set(selection);
    this.hold.set(result.data);
    this.write(CHECKOUT_KEY, { selection, hold: result.data });
    this.startClock();
    return result;
  }

  /** Holds every tour of a full day at once; the checkout counts down with the hold that ends first. */
  async reserveFullDay(
    selection: BookingSelection & { fullDay: FullDaySelection },
    turnstileToken?: string | null,
  ): Promise<ApiResult<Hold>> {
    const tours = selection.fullDay.tours;
    const result = await this.api.createFullDayHolds({
      departureIds: tours.map((t) => t.departureId),
      seats: selection.adults + selection.children,
      ...(turnstileToken ? { turnstileToken } : {}),
    });
    if (!result.ok) {
      return result;
    }

    await this.release();
    const holds = result.data.data;
    const held = {
      ...selection,
      fullDay: {
        ...selection.fullDay,
        tours: tours.map((t, i) => ({ ...t, holdToken: holds[i].token })),
      },
    };
    const first = [...holds].sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt))[0];
    this.selection.set(held);
    this.hold.set(first);
    this.write(CHECKOUT_KEY, { selection: held, hold: first });
    this.startClock();
    return { ok: true, data: first };
  }

  /** Gives the seats back (the visitor changed their mind or left the checkout). */
  async release(): Promise<void> {
    const hold = this.hold();
    const tokens = this.selection()?.fullDay?.tours.map((t) => t.holdToken) ?? [hold?.token];
    this.clear();
    await Promise.all(
      tokens
        .filter((token): token is string => !!token)
        .map((token) => this.api.releaseHold(token)),
    );
  }

  /** Forgets the selection and hold without calling the API (the hold became a booking). */
  clear(): void {
    this.stopClock();
    this.selection.set(null);
    this.hold.set(null);
    this.write(CHECKOUT_KEY, null);
  }

  remember(reference: string, booking: RememberedBooking): void {
    this.write(BOOKING_KEY + reference, booking);
  }

  /** Marks `reference` as created but not paid (`null` once it is paid). */
  markUnpaid(reference: string | null): void {
    this.write(UNPAID_KEY, reference);
  }

  /** The unpaid booking of this tab, if its access token is still known. */
  unpaid(): string | null {
    const reference = this.read<string>(UNPAID_KEY);
    return reference && this.remembered(reference) ? reference : null;
  }

  remembered(reference: string): RememberedBooking | null {
    return this.read<RememberedBooking>(BOOKING_KEY + reference);
  }

  private startClock(): void {
    this.stopClock();
    this.clock.set(Date.now());
    if (this.browser) {
      this.timer = setInterval(() => {
        this.clock.set(Date.now());
        if (this.secondsLeft() === 0) {
          this.stopClock();
        }
      }, 1000);
    }
  }

  private stopClock(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private read<T>(key: string): T | null {
    try {
      const raw = this.document.defaultView?.sessionStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      const storage = this.document.defaultView?.sessionStorage;
      if (value === null) {
        storage?.removeItem(key);
      } else {
        storage?.setItem(key, JSON.stringify(value));
      }
    } catch {
      // Without storage the checkout still works until the page is reloaded.
    }
  }
}
