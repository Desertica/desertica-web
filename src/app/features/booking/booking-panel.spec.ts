import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNativeDateAdapter } from '@spartan-ng/brain/date-time';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { BookingFlow } from '../../core/booking/booking-flow';
import { CartService } from '../../core/booking/cart';
import { CatalogService } from '../../core/catalog/catalog';
import { CurrencyService } from '../../core/currency/currency';
import { FloatingUi } from '../../core/layout/floating-ui';
import { DEPARTURE_ID, QUOTE, departure, tomorrowDeparture } from '../../testing/booking-fixtures';
import { stubMatchMedia } from '../../testing/match-media';
import { mockApi } from '../../testing/mock-api';
import { loadPublicApi, publicTour } from '../../testing/public-api';
import { settle } from '../../testing/settle';
import { BookingPanel } from './booking-panel';

type PanelInternals = {
  onDate: (date: Date | undefined) => void;
  adults: () => number;
  bump: (kind: 'adults' | 'children', delta: 1 | -1) => void;
};

type PublicApi = Parameters<typeof loadPublicApi>[1];
/** What the booking system says about the tour and the party. */
const API: PublicApi = {
  tours: [publicTour({ format: 'BOTH', languages: ['es', 'en'] })],
  rules: { depositPercent: 20, availabilityMonths: 3, adultsMin: 1, childrenMin: 0, peopleMax: 12, anonymousBoletaMaxCents: 0 },
};

describe('BookingPanel', () => {
  let mock: ReturnType<typeof mockApi>;
  const day = tomorrowDeparture();

  beforeEach(async () => {
    sessionStorage.clear();
    stubMatchMedia(() => false);
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'checkout', children: [] }]),
        provideSpartanHlm(),
        provideNativeDateAdapter(),
      ],
    }).compileComponents();
  });

  afterEach(() => mock?.restore());

  const mount = async (
    overrides: Parameters<typeof mockApi>[0] = {},
    api: PublicApi | null = API,
  ) => {
    mock = mockApi({
      'GET /public/tours/*/availability': (call) => ({
        body: { data: call.query.get('month') === day.month ? [departure(day.startsAt)] : [] },
      }),
      'POST /public/quotes': () => ({ body: QUOTE }),
      'POST /public/holds': () => ({
        status: 201,
        body: {
          token: 'hold-1',
          departureId: DEPARTURE_ID,
          seats: 2,
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
        },
      }),
      ...overrides,
    });
    if (api) {
      loadPublicApi(TestBed, api);
    }

    const catalog = TestBed.inject(CatalogService);
    const fixture = TestBed.createComponent(BookingPanel);
    const resolved = catalog.resolvedTour('dune-buggy')!;
    fixture.componentRef.setInput('tour', resolved.tour);
    await settle(fixture);
    return { fixture, internals: fixture.componentInstance as unknown as PanelInternals };
  };

  const text = (element: HTMLElement) => element.textContent?.replace(/\s+/g, ' ') ?? '';

  it('loads each month of availability in the chosen currency, format and language', async () => {
    await mount();

    const calls = mock.calls.filter(
      (call) => call.path === '/public/tours/dune-buggy/availability',
    );
    expect(calls).toHaveLength(3);
    expect(calls.map((call) => call.query.get('currency'))).toEqual(['USD', 'USD', 'USD']);
    expect(calls[0]?.query.get('format')).toBe('SHARED');
    expect(calls[0]?.query.get('language')).toBe('en');
    expect(new Set(calls.map((call) => call.query.get('month'))).size).toBe(3);
  });

  it('takes the calendar months and party limits from the booking rules, and hides filters the API does not list', async () => {
    const { fixture, internals } = await mount(
      {},
      {
        tours: [publicTour({ format: 'PRIVATE' })],
        rules: {
          depositPercent: 20,
          availabilityMonths: 2,
          adultsMin: 2,
          childrenMin: 0,
          peopleMax: 3,
          anonymousBoletaMaxCents: 0,
        },
      },
    );
    const calls = mock.calls.filter(
      (call) => call.path === '/public/tours/dune-buggy/availability',
    );
    expect(calls).toHaveLength(2);
    expect(calls[0]?.query.get('format')).toBe('PRIVATE');
    // The CMS starts at 1 adult; the API minimum is 2 and the party stops at 3.
    expect(internals.adults()).toBe(2);
    internals.bump('adults', -1);
    expect(internals.adults()).toBe(2);
    internals.bump('adults', 1);
    internals.bump('adults', 1);
    expect(internals.adults()).toBe(3);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#booking-language-label')).toBeNull();
    expect(root.querySelector('#booking-format-label')).toBeNull();
  });

  it('marks the seat count in the accent colour only when three or fewer are left', async () => {
    const { internals } = await mount();
    const few = internals as unknown as { fewSeats: (d: ReturnType<typeof departure>) => boolean };
    expect(few.fewSeats(departure(day.startsAt, 3))).toBe(true);
    expect(few.fewSeats(departure(day.startsAt, 1))).toBe(true);
    expect(few.fewSeats(departure(day.startsAt, 4))).toBe(false);
  });

  it('keeps working with the built-in limits when the API has no public data', async () => {
    const { fixture, internals } = await mount({}, null);
    const calls = mock.calls.filter(
      (call) => call.path === '/public/tours/dune-buggy/availability',
    );
    expect(calls).toHaveLength(3);
    expect(internals.adults()).toBe(1);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('#booking-language-label'),
    ).toBeNull();
  });

  it('reloads prices when the visitor switches to soles', async () => {
    const { fixture } = await mount();
    TestBed.inject(CurrencyService).set('PEN');
    await settle(fixture);

    const currencies = mock.calls
      .filter((call) => call.path.endsWith('/availability'))
      .map((call) => call.query.get('currency'));
    expect(currencies.slice(-3)).toEqual(['PEN', 'PEN', 'PEN']);
  });

  it('quotes the group for the single departure of the picked day', async () => {
    const { fixture, internals } = await mount();
    internals.onDate(day.date);
    await settle(fixture);

    const quote = mock.calls.find((call) => call.path === '/public/quotes');
    expect(quote?.body).toEqual({
      departureId: DEPARTURE_ID,
      adults: 1,
      children: 0,
      currency: 'USD',
    });
    const total = fixture.nativeElement.querySelector('#booking-total') as HTMLElement;
    expect(total.textContent).toMatch(/US\$\s158/);
    expect(text(fixture.nativeElement)).toContain('09:00');

    internals.bump('adults', 1);
    await settle(fixture);
    expect(mock.calls.filter((call) => call.path === '/public/quotes').at(-1)?.body).toMatchObject({
      adults: 2,
    });
  });

  it('adds the picked departure to the cart without holding seats, and has no currency buttons of its own', async () => {
    const { fixture, internals } = await mount();
    internals.onDate(day.date);
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#booking-currency-label')).toBeNull();
    (root.querySelector('#booking-add') as HTMLButtonElement).click();
    await settle(fixture);

    const cart = TestBed.inject(CartService);
    expect(cart.items()).toHaveLength(1);
    expect(cart.items()[0]).toMatchObject({
      tourSlug: 'dune-buggy',
      departureId: DEPARTURE_ID,
      currency: 'USD',
      adults: 1,
    });
    expect(mock.calls.some((call) => call.path === '/public/holds')).toBe(false);
    // In the cart: the panel shows the trip, not the form again.
    expect(root.querySelector('#booking-in-trip')).not.toBeNull();
    expect(root.querySelector('#booking-add')).toBeNull();

    // "Add another date" brings the form back; the departure already in the cart would be replaced, so it says "update".
    (root.querySelector('#booking-add-another') as HTMLButtonElement).click();
    await settle(fixture);
    expect(text(root.querySelector('#booking-add')!).trim()).toBe('Update in cart');
    internals.bump('adults', 1);
    await settle(fixture);
    (root.querySelector('#booking-add') as HTMLButtonElement).click();
    await settle(fixture);
    expect(cart.items()).toHaveLength(1);
    expect(cart.items()[0]?.adults).toBe(2);
    expect(root.querySelector('#booking-in-trip')).not.toBeNull();
  });

  it('holds the seats and moves on to the checkout', async () => {
    const { fixture, internals } = await mount();
    internals.onDate(day.date);
    await settle(fixture);

    (fixture.nativeElement.querySelector('#booking-continue') as HTMLButtonElement).click();
    await settle(fixture);

    expect(mock.calls.find((call) => call.path === '/public/holds')?.body).toEqual({
      departureId: DEPARTURE_ID,
      seats: 1,
    });
    const flow = TestBed.inject(BookingFlow);
    expect(flow.hold()?.token).toBe('hold-1');
    expect(flow.selection()).toMatchObject({ tourSlug: 'dune-buggy', currency: 'USD', adults: 1 });
    // also kept in the cart, so leaving the checkout does not lose it
    expect(TestBed.inject(CartService).items()).toMatchObject([{ departureId: DEPARTURE_ID }]);
    expect(TestBed.inject(Router).url).toBe('/checkout');
  });

  describe('changing an item already chosen', () => {
    const item = () => ({
      tourSlug: 'dune-buggy',
      departureId: DEPARTURE_ID,
      startsAt: day.startsAt,
      meetingPoint: null,
      currency: 'USD' as const,
      format: 'SHARED' as const,
      language: 'es',
      adults: 2,
      children: 0,
      quote: QUOTE,
      paymentKind: 'DEPOSIT' as const,
    });

    const edit = async (holdOnSave: boolean) => {
      const mounted = await mount();
      mounted.fixture.componentRef.setInput('editing', item());
      mounted.fixture.componentRef.setInput('holdOnSave', holdOnSave);
      await settle(mounted.fixture);
      const saved = vi.fn();
      mounted.fixture.componentInstance.saved.subscribe(saved);
      return { ...mounted, saved };
    };

    it('starts from the item and has one save button, without the cart and the mobile bar', async () => {
      const { fixture, internals } = await edit(false);
      const root = fixture.nativeElement as HTMLElement;

      expect(internals.adults()).toBe(2);
      expect(root.querySelector('#booking-save')).not.toBeNull();
      expect(root.querySelector('#booking-continue')).toBeNull();
      expect(root.querySelector('#booking-add')).toBeNull();
      expect(document.querySelector('#booking-bar')).toBeNull();
    });

    it('in the cart, saves the change without holding seats', async () => {
      const { fixture, saved } = await edit(false);
      (fixture.nativeElement.querySelector('#booking-save') as HTMLButtonElement).click();
      await settle(fixture);

      expect(mock.calls.some((call) => call.path === '/public/holds')).toBe(false);
      expect(saved).toHaveBeenCalledWith({
        previous: DEPARTURE_ID,
        next: expect.objectContaining({ departureId: DEPARTURE_ID, adults: 2, paymentKind: 'DEPOSIT' }),
      });
    });

    it('in the checkout, holds the new seats before saving', async () => {
      const { fixture, saved } = await edit(true);
      (fixture.nativeElement.querySelector('#booking-save') as HTMLButtonElement).click();
      await settle(fixture);

      expect(mock.calls.find((call) => call.path === '/public/holds')?.body).toEqual({ departureId: DEPARTURE_ID, seats: 2 });
      expect(TestBed.inject(BookingFlow).hold()?.token).toBe('hold-1');
      expect(saved).toHaveBeenCalledTimes(1);
      expect(TestBed.inject(Router).url).not.toBe('/checkout');
    });
  });

  it('shows the total with the deposit and the free date change as reasons to book, and leaves the choice to the checkout', async () => {
    const { fixture, internals } = await mount();
    internals.onDate(day.date);
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#booking-total [aria-hidden="true"]')?.textContent).toBe('*');
    expect(root.querySelector('#booking-tax-note')?.textContent).toContain('(*)');
    expect(root.querySelector('[for="booking-pay-deposit"]')).toBeNull();
    expect(text(root.querySelector('#booking-deposit')!)).toContain('20%');
    expect(text(root.querySelector('#booking-deposit')!)).toContain('US$ 31.60');
    expect(text(root.querySelector('#booking-date-change')!)).toMatch(/24 h/);

    (root.querySelector('#booking-continue') as HTMLButtonElement).click();
    await settle(fixture);

    expect(TestBed.inject(BookingFlow).selection()?.paymentKind).toBeUndefined();
  });

  it('shows the tour already in the cart with its photo, date, party and total, also when the page opens again', async () => {
    const first = await mount();
    first.internals.onDate(day.date);
    await settle(first.fixture);
    (first.fixture.nativeElement.querySelector('#booking-add') as HTMLButtonElement).click();
    await settle(first.fixture);
    first.fixture.destroy();

    // Back from the cart: a new panel reads the cart.
    const { fixture } = await mount();
    const root = fixture.nativeElement as HTMLElement;
    const item = root.querySelector('[data-trip-item]') as HTMLElement;
    expect(text(root.querySelector('#booking-in-trip')!)).toContain('In your trip');
    expect(item.querySelector('img')).not.toBeNull();
    expect(text(item)).toContain('09:00');
    expect(text(item)).toContain('1 adult · Group');
    expect(text(item)).toContain('US$ 158');
    expect(root.querySelector('#booking-view-cart')?.getAttribute('href')).toMatch(/\/cart$/);
  });

  it('explains a full departure and refreshes availability', async () => {
    const { fixture, internals } = await mount({
      'POST /public/holds': () => ({
        status: 409,
        body: { statusCode: 409, error: 'Conflict', message: 'No seats' },
      }),
    });
    internals.onDate(day.date);
    await settle(fixture);
    const before = mock.calls.filter((call) => call.path.endsWith('/availability')).length;

    (fixture.nativeElement.querySelector('#booking-continue') as HTMLButtonElement).click();
    await settle(fixture);

    expect(text(fixture.nativeElement.querySelector('#booking-error'))).toContain(
      'not enough seats',
    );
    expect(mock.calls.filter((call) => call.path.endsWith('/availability')).length).toBeGreaterThan(
      before,
    );
    expect(TestBed.inject(BookingFlow).hold()).toBeNull();
  });

  it('offers the next departures as one-tap cards, with the few-seats note only when it applies', async () => {
    const { fixture } = await mount({
      'GET /public/tours/*/availability': (call) => ({
        body: { data: call.query.get('month') === day.month ? [departure(day.startsAt, 2)] : [] },
      }),
    });
    const root = fixture.nativeElement as HTMLElement;
    const cards = root.querySelectorAll<HTMLLabelElement>('#booking-departures label');
    expect(cards).toHaveLength(1);
    expect(text(cards[0]!)).toContain('09:00');
    expect(cards[0]!.querySelector('.text-tierra')?.textContent).toBe('2 left');
    expect(text(root.querySelector('#booking-date')!)).toContain('See more dates');

    cards[0]!.click();
    await settle(fixture);
    expect(mock.calls.find((call) => call.path === '/public/quotes')?.body).toMatchObject({
      departureId: DEPARTURE_ID,
    });
    expect(root.querySelector('#booking-total')).not.toBeNull();
  });

  it('shows the party counters without opening anything', async () => {
    const { fixture } = await mount();
    const root = fixture.nativeElement as HTMLElement;
    const plus = root.querySelector('#booking-children')!.nextElementSibling as HTMLButtonElement;
    plus.click();
    await settle(fixture);
    expect(root.querySelector('#booking-children')?.textContent?.trim()).toBe('1');
  });

  it('puts a bottom bar with the total on the button in <body> for phones, and takes it away on leave', async () => {
    const { fixture, internals } = await mount();
    const floating = TestBed.inject(FloatingUi);
    expect(floating.bottomBar()).toBe(true);
    expect(document.querySelector('#booking-bar #booking-bar-summary')).toBeNull();

    internals.onDate(day.date);
    await settle(fixture);
    expect(document.querySelector('#booking-bar')?.closest('app-booking-panel')).toBeNull();
    expect(document.querySelector('#booking-bar-summary')).not.toBeNull();
    expect(text(document.querySelector('#booking-bar-book')!)).toContain('Book US$ 158');

    (document.querySelector('#booking-bar-book') as HTMLButtonElement).click();
    await settle(fixture);
    expect(TestBed.inject(Router).url).toBe('/checkout');

    fixture.destroy();
    expect(document.querySelector('#booking-bar')).toBeNull();
    expect(floating.bottomBar()).toBe(false);
  });

  it('says so when nothing is available and when the API is down', async () => {
    const empty = await mount({
      'GET /public/tours/*/availability': () => ({ body: { data: [] } }),
    });
    expect(text(empty.fixture.nativeElement)).toContain('No departures');
    mock.restore();
    TestBed.resetTestingModule();

    await TestBed.configureTestingModule({
      providers: [provideRouter([]), provideSpartanHlm(), provideNativeDateAdapter()],
    }).compileComponents();
    const down = await mount({
      'GET /public/tours/*/availability': () => ({
        status: 500,
        body: { statusCode: 500, error: 'x', message: 'x' },
      }),
    });
    expect(text(down.fixture.nativeElement)).toContain('could not load availability');
  });
});
