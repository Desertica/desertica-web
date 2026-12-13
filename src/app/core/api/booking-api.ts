import { Injectable, inject } from '@angular/core';
import { ApiClient } from './api-client';
import type { components, paths } from './schema';

type Schemas = components['schemas'];

export type Currency = Schemas['Currency'];
export type TourFormat = Schemas['TourFormat'];
export type IdDocType = Schemas['IdDocType'];
export type AvailableDeparture = Schemas['AvailableDeparture'];
export type Quote = Schemas['Quote'];
export type QuoteRequest = Schemas['QuoteRequest'];
export type Hold = Schemas['Hold'];
export type CreatePublicBooking = Schemas['CreatePublicBooking'];
export type PublicBooking = Schemas['PublicBooking'];
export type PublicBookingCreated = Schemas['PublicBookingCreated'];
export type LegalDocument = Schemas['LegalDocument'];
export type PublicFullDayPlan = Schemas['PublicFullDayPlan'];
export type FullDayQuote = Schemas['FullDayQuote'];
export type FullDaySuggestion = {
  planSlug: string;
  waitMinutes: number;
  quote: FullDayQuote;
};
export type FullDayQuoteRequest = Schemas['FullDayQuoteRequest'];
export type CreateFullDayBooking = Schemas['CreateFullDayBooking'];
export type FullDayBlockDepartures = {
  blockId: string;
  departures: (AvailableDeparture & { tourSlug: string })[];
};
export type LegalDocumentWithText = Schemas['LegalDocumentWithText'];
export type PaymentOption = PublicBooking['paymentOptions'][number];
export type PaymentKind = Schemas['PaymentKind'];
export type CulqiChargeResult = Schemas['CulqiChargeResult'];
export type PaymentLinkInfo = Schemas['PaymentLinkInfo'];
export type WaiverForm = Schemas['WaiverForm'];
export type SignWaiver = NonNullable<
  paths['/public/waivers/{token}/sign']['post']['requestBody']
>['content']['application/json'];

/**
 * What a payment is made against: a booking (the visitor holds its access token) or a payment link
 * from an e-mail (the link token itself is the credential).
 */
export type PayTarget =
  { type: 'booking'; reference: string; accessToken: string } | { type: 'link'; token: string };

/**
 * Body of a Culqi charge (`CulqiChargeRequest` in the contract). The 3DS retry repeats the token
 * and the device id and adds `paymentId` and the browser's `authentication3DS`.
 */
export type CulqiChargeInput = {
  kind: PaymentKind;
  token: string;
  email: string;
  /** The `REQUIRES_ACTION` payment that the 3DS retry continues. */
  paymentId?: string;
  deviceId?: string;
  authentication3DS?: Record<string, unknown>;
};

export type ApiFailure = {
  ok: false;
  /** HTTP status, or `0` when the request never got an answer. */
  status: number;
  message: string;
  /** Seconds, from `Retry-After`, when the API asks the client to wait. */
  retryAfter?: number;
};
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;

type Raw<T> = { data?: T; error?: unknown; response: Response };

/** Maps an `openapi-fetch` answer (or a network error) onto `ApiResult`. */
async function settle<T>(call: Promise<Raw<T>>): Promise<ApiResult<T>> {
  try {
    const { data, error, response } = await call;
    if (response.ok && data !== undefined) {
      return { ok: true, data };
    }

    if (response.ok) {
      // 202/204 carry no body: success without data.
      return { ok: true, data: undefined as T };
    }

    const retry = Number(response.headers.get('retry-after'));
    return {
      ok: false,
      status: response.status,
      message: messageOf(error),
      ...(Number.isFinite(retry) && retry > 0 ? { retryAfter: retry } : {}),
    };
  } catch {
    return { ok: false, status: 0, message: 'network' };
  }
}

function messageOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message: unknown }).message;
    return Array.isArray(message) ? message.join(', ') : String(message);
  }

  return 'error';
}

/**
 * Thin wrapper over the public operations of the API contract. Every method keeps the operation's
 * own request and response types; money stays in minor units (`*Cents`) until a view formats it.
 */
@Injectable({ providedIn: 'root' })
export class BookingApi {
  private readonly api = inject(ApiClient).http;

  availability(
    slug: string,
    query: { month: string; currency: Currency; format?: TourFormat; language?: string },
  ): Promise<ApiResult<{ data: AvailableDeparture[] }>> {
    return settle(
      this.api.GET('/public/tours/{slug}/availability', {
        params: { path: { slug }, query },
      }),
    );
  }

  quote(body: QuoteRequest): Promise<ApiResult<Quote>> {
    return settle(this.api.POST('/public/quotes', { body }));
  }

  createHold(body: {
    departureId: string;
    seats: number;
    turnstileToken?: string;
  }): Promise<ApiResult<Hold>> {
    return settle(this.api.POST('/public/holds', { body }));
  }

  releaseHold(token: string): Promise<ApiResult<void>> {
    return settle(this.api.DELETE('/public/holds/{token}', { params: { path: { token } } }));
  }

  createBooking(
    body: CreatePublicBooking,
    idempotencyKey: string,
  ): Promise<ApiResult<PublicBookingCreated>> {
    return settle(
      this.api.POST('/public/bookings', {
        body,
        params: { header: { 'Idempotency-Key': idempotencyKey } },
      }),
    );
  }

  fullDayPlans(): Promise<ApiResult<{ data: PublicFullDayPlan[] }>> {
    return settle(this.api.GET('/public/full-day-plans'));
  }

  fullDayAvailability(
    slug: string,
    date: string,
    currency: Currency,
  ): Promise<ApiResult<{ data: FullDayBlockDepartures[] }>> {
    return settle(
      this.api.GET('/public/full-day-plans/{slug}/availability', {
        params: { path: { slug }, query: { date, currency } },
      }),
    );
  }

  /** Two-tour full days that can be built from a chosen departure, best fit first. */
  fullDaySuggestions(
    departureId: string,
    party: { adults: number; children: number },
    currency: Currency,
  ): Promise<ApiResult<{ data: FullDaySuggestion[] }>> {
    return settle(
      this.api.GET('/public/full-day-suggestions', {
        params: {
          query: { departureId, adults: party.adults, children: party.children, currency },
        },
      }),
    );
  }

  fullDayQuote(body: FullDayQuoteRequest): Promise<ApiResult<FullDayQuote>> {
    return settle(this.api.POST('/public/full-day-quotes', { body }));
  }

  /** Holds every tour of the day at once (one Turnstile challenge for all). */
  createFullDayHolds(body: {
    departureIds: string[];
    seats: number;
    turnstileToken?: string;
  }): Promise<ApiResult<{ data: Hold[] }>> {
    return settle(this.api.POST('/public/full-day-holds', { body }));
  }

  /**
   * Books the day: one booking per tour, paid together through the first one. The checkout gets that first
   * booking with the day's totals, so it shows and charges the whole day.
   */
  async createFullDayBooking(
    body: CreateFullDayBooking,
    idempotencyKey: string,
  ): Promise<ApiResult<PublicBookingCreated>> {
    const result = await settle(
      this.api.POST('/public/full-day-bookings', {
        body,
        params: { header: { 'Idempotency-Key': idempotencyKey } },
      }),
    );
    if (!result.ok) {
      return result;
    }
    const { bookings, accessToken, totalCents, depositCents } = result.data;
    const pendingCents = bookings.reduce((sum, b) => sum + b.pendingCents, 0);
    return {
      ok: true,
      data: { booking: { ...bookings[0], totalCents, depositCents, pendingCents }, accessToken },
    };
  }

  requestBookingAccess(body: { reference: string; email: string }): Promise<ApiResult<void>> {
    return settle(this.api.POST('/public/bookings/access', { body }));
  }

  booking(reference: string, accessToken: string): Promise<ApiResult<PublicBooking>> {
    return settle(
      this.api.GET('/public/bookings/{reference}', {
        params: { path: { reference } },
        // The booking token is a security scheme, so the contract does not type it as a parameter.
        headers: { 'X-Booking-Token': accessToken },
      }),
    );
  }

  /** The version in force of a global legal document with its text (the legal pages show it). */
  legalDocument(
    kind: 'TERMS' | 'PRIVACY' | 'CANCELLATION' | 'COOKIES' | 'CONDUCT',
    locale: string,
  ): Promise<ApiResult<LegalDocumentWithText>> {
    return settle(
      this.api.GET('/public/legal-documents/{kind}', {
        params: { path: { kind }, query: { locale } },
      }),
    );
  }

  /**
   * Whether the API can serve that version as a PDF (LaTeX). The first call composes it (about a second), so this
   * also warms the API's copy before a visitor opens the viewer.
   */
  async legalDocumentPdf(
    kind: 'TERMS' | 'PRIVACY' | 'CANCELLATION' | 'COOKIES' | 'CONDUCT',
    locale: string,
  ): Promise<boolean> {
    try {
      const { response } = await this.api.GET('/public/legal-documents/{kind}/pdf', {
        params: { path: { kind }, query: { locale } },
        parseAs: 'arrayBuffer',
      });
      return response.ok && response.headers.get('content-type') === 'application/pdf';
    } catch {
      return false;
    }
  }

  legalDocuments(locale: string): Promise<ApiResult<{ data: LegalDocument[] }>> {
    return settle(
      this.api.GET('/public/legal-documents/current', { params: { query: { locale } } }),
    );
  }

  /** The same token goes in the header for bookings and in the path for payment links. */
  culqiCharge(
    target: PayTarget,
    input: CulqiChargeInput,
    idempotencyKey: string,
  ): Promise<ApiResult<CulqiChargeResult>> {
    const header = { 'Idempotency-Key': idempotencyKey };
    if (target.type === 'link') {
      const { kind: _kind, ...body } = input;
      return settle(
        this.api.POST('/public/payment-links/{token}/culqi-charge', {
          body,
          params: { path: { token: target.token }, header },
        }),
      );
    }

    return settle(
      this.api.POST('/public/bookings/{reference}/payments/culqi-charge', {
        body: input,
        params: { path: { reference: target.reference }, header },
        headers: { 'X-Booking-Token': target.accessToken },
      }),
    );
  }

  paymentLink(token: string): Promise<ApiResult<PaymentLinkInfo>> {
    return settle(this.api.GET('/public/payment-links/{token}', { params: { path: { token } } }));
  }

  waiver(token: string): Promise<ApiResult<WaiverForm>> {
    return settle(this.api.GET('/public/waivers/{token}', { params: { path: { token } } }));
  }

  signWaiver(token: string, body: SignWaiver): Promise<ApiResult<WaiverForm>> {
    return settle(
      this.api.POST('/public/waivers/{token}/sign', { body, params: { path: { token } } }),
    );
  }

  recordConsent(body: {
    anonymousId: string;
    categories: Record<string, boolean>;
    policyVersion: number;
  }): Promise<ApiResult<void>> {
    return settle(this.api.POST('/public/consents', { body }));
  }
}
