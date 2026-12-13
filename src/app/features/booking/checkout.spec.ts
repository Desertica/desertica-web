import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { AnalyticsService } from '../../core/analytics/analytics';
import { AttributionService } from '../../core/analytics/attribution';
import { ConsentService } from '../../core/analytics/consent';
import { BookingFlow, type BookingSelection } from '../../core/booking/booking-flow';
import { DEPARTURE_ID, LEGAL_DOCUMENTS, LEGAL_IDS, QUOTE, publicBooking } from '../../testing/booking-fixtures';
import { stubMatchMedia } from '../../testing/match-media';
import { mockApi } from '../../testing/mock-api';
import { settle } from '../../testing/settle';
import { CheckoutStep } from '../../core/booking/checkout-step';
import { loadPublicApi } from '../../testing/public-api';
import { Checkout, fullName } from './checkout';

const selection = (): BookingSelection => ({
  tourSlug: 'dune-buggy',
  departureId: DEPARTURE_ID,
  startsAt: '2026-12-01T14:00:00.000Z',
  meetingPoint: 'Plaza de Armas, Ica',
  currency: 'USD',
  format: 'PRIVATE',
  language: 'es',
  adults: 2,
  children: 1,
  quote: QUOTE,
});

type CheckoutInternals = {
  form: Checkout['form'];
  step: { set(value: 1 | 2): void; (): 1 | 2 };
  setBillingMode(mode: 'none' | 'named' | 'factura'): void;
};

describe('Checkout', () => {
  let mock: ReturnType<typeof mockApi>;
  const track = vi.fn();

  beforeEach(async () => {
    sessionStorage.clear();
    track.mockReset();
    stubMatchMedia(() => false);
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideSpartanHlm(),
        { provide: AnalyticsService, useValue: { track } },
      ],
    }).compileComponents();
  });

  afterEach(() => mock?.restore());

  const created = () => ({
    status: 201,
    body: {
      booking: publicBooking(),
      accessToken: 'access-1',
      paymentOptions: [{ provider: 'CULQI', kinds: ['FULL', 'DEPOSIT'] }],
    },
  });

  const mount = async (routes: Parameters<typeof mockApi>[0] = {}, withHold = true, picked: Partial<BookingSelection> = {}) => {
    mock = mockApi({
      'GET /public/legal-documents/current': () => ({ body: { data: LEGAL_DOCUMENTS } }),
      'POST /public/bookings': created,
      ...routes,
    });
    const flow = TestBed.inject(BookingFlow);
    if (withHold) {
      flow.selection.set({ ...selection(), ...picked });
      flow.hold.set({
        token: 'hold-1',
        departureId: DEPARTURE_ID,
        seats: 3,
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      });
    }

    const fixture = TestBed.createComponent(Checkout);
    await settle(fixture);
    return { fixture, form: (fixture.componentInstance as unknown as CheckoutInternals).form, flow };
  };

  const fill = (form: Checkout['form'], overrides: { docType?: 'BOLETA' | 'FACTURA'; idDocNumber?: string; idDocType?: 'DNI' | 'RUC' } = {}) => {
    form.controls.customer.patchValue({ firstName: 'Ana', lastName: 'Perez', email: 'ana@example.com', phone: '+51987654321', country: 'PE' });
    form.controls.passengers.controls.forEach((person, index) => person.setValue({ firstName: `Pax${index}`, lastName: 'Perez', idDocType: 'DNI', idDocNumber: `1234567${index}` }));
    form.controls.billing.patchValue({
      docType: overrides.docType ?? 'BOLETA',
      idDocType: overrides.idDocType ?? 'DNI',
      idDocNumber: overrides.idDocNumber ?? '12345678',
      name: 'Ana Perez',
      address: 'Av. Lima 123',
    });
    form.controls.accept.setValue(true);
  };

  /** Step 2 (billing, payment, terms) without going through step 1's checks. */
  const payStep = async (fixture: ReturnType<typeof TestBed.createComponent<Checkout>>) => {
    (fixture.componentInstance as unknown as CheckoutInternals).step.set(2);
    await settle(fixture);
  };

  const submit = async (fixture: ReturnType<typeof TestBed.createComponent<Checkout>>, ready: Parameters<typeof settle>[0]) => {
    await payStep(fixture);
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle(ready);
  };

  it('goes to the payment step only with valid details, and back without losing them', async () => {
    const { fixture, form } = await mount();
    const root = fixture.nativeElement as HTMLElement;
    const internals = fixture.componentInstance as unknown as CheckoutInternals;

    (root.querySelector('#checkout-next') as HTMLButtonElement).click();
    await settle(fixture);
    expect(internals.step()).toBe(1);
    expect(root.textContent).toContain('This field is required');

    fill(form);
    (root.querySelector('#checkout-next') as HTMLButtonElement).click();
    await settle(fixture);
    expect(internals.step()).toBe(2);
    expect(root.querySelector('#checkout-step-2')).not.toBeNull();
    expect(root.querySelector('form [aria-current="step"]')?.textContent).toContain('Payment');
    // step 1 folds into one line with what was entered, and an Edit button
    expect(root.querySelector('#checkout-details-line')?.textContent).toContain('ana@example.com');
    expect(root.querySelector('#checkout-edit')).not.toBeNull();
    // the header shows the same step
    expect(TestBed.inject(CheckoutStep).current()).toBe(2);

    (root.querySelector('#checkout-prev') as HTMLButtonElement).click();
    await settle(fixture);
    expect(internals.step()).toBe(1);
    expect((root.querySelector('#c-first') as HTMLInputElement).value).toBe('Ana');
  });

  it('changes the date or party from the summary in a side panel, keeping the seats until the change is saved', async () => {
    const { fixture, flow } = await mount();
    (fixture.nativeElement.querySelector('#checkout-change') as HTMLButtonElement).click();
    await settle(fixture);
    expect(document.querySelector('[role=dialog] #booking-save')).not.toBeNull();
    expect(flow.hold()?.token).toBe('hold-1');
    expect(TestBed.inject(Router).url).not.toBe('/tours/dune-buggy');
  });

  it('after a change of party, keeps one passenger entry per traveller and the cart in step', async () => {
    const { fixture, form } = await mount();
    const change = (fixture.componentInstance as unknown as { onChanged(c: { previous: string; next: BookingSelection }): void }).onChanged.bind(fixture.componentInstance);
    form.controls.passengers.at(0).patchValue({ firstName: 'Ana' });

    change({ previous: DEPARTURE_ID, next: { ...selection(), adults: 4, children: 1 } });
    expect(form.controls.passengers.length).toBe(5);
    change({ previous: DEPARTURE_ID, next: { ...selection(), adults: 1, children: 0 } });
    expect(form.controls.passengers.length).toBe(1);
    expect(form.controls.passengers.at(0).value.firstName).toBe('Ana');
  });

  it('asks for a selection first when there is no seat hold', async () => {
    const { fixture } = await mount({}, false);

    expect(fixture.nativeElement.querySelector('#checkout-empty')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('shows the selection, a countdown and one passenger entry per traveller', async () => {
    const { fixture, form } = await mount();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#checkout-tour')?.textContent).toContain('Dune buggy');
    expect(root.querySelector('#checkout-total')?.textContent).toMatch(/US\$\s158/);
    expect(root.querySelector('#checkout-timer')?.textContent).toMatch(/\d\d:\d\d/);
    expect(form.controls.passengers.length).toBe(3);
    expect(root.querySelector('label[for="c-first"] .text-tierra')).not.toBeNull();
    // WhatsApp is how bookings are handled, so the phone is required
    expect(root.querySelector('label[for="c-phone"] .text-tierra')).not.toBeNull();
    expect(root.querySelector('#checkout-step-1')).not.toBeNull();
    expect(root.querySelector('#checkout-step-2')).toBeNull();

    await payStep(fixture);
    // friendly first, but the no-refund rule is still said before paying
    expect(root.querySelector('#checkout-cancellation')?.textContent).toContain('You can change the date for free');
    expect(root.querySelector('#checkout-cancellation')?.textContent).toContain('If you cancel, there is no refund');
    expect(root.querySelector('#checkout-cancellation a')?.getAttribute('href')).toBe('/cancellation');
    const deposit = root.querySelector('label[for="k-deposit"]')?.textContent?.replace(/\s+/g, ' ');
    expect(deposit).toContain('Book with 20% today');
    expect(deposit).toContain('US$ 31.60');
    expect(deposit).toContain('The rest (US$ 126.40) is paid on the day of the tour.');
    // one box for the three documents, each with its own link
    expect(root.querySelectorAll('label[for^="accept"]')).toHaveLength(1);
    expect([...root.querySelectorAll('label[for="accept-all"] a')].map((a) => a.getAttribute('href'))).toEqual(['/terms', '/cancellation', '/privacy']);
    expect(root.textContent?.replace(/\s+/g, ' ')).toContain('2 adults · 1 child');
    expect(root.querySelector('label[for="accept-all"]')?.textContent?.replace(/\s+/g, ' ').trim()).toMatch(/^I accept the terms and conditions, the cancellation policy and the privacy policy\. ?\*$/);
    expect(root.textContent).not.toMatch(/\(version \d+\)/);
    expect(root.querySelectorAll('select, input[type="checkbox"]')).toHaveLength(0);
    expect(root.querySelector('app-required-note')).not.toBeNull();
    expect(root.querySelector('label[for="b-address"] .text-tierra')).toBeNull();
    expect(root.textContent).not.toContain('(optional)');
  });

  it('creates the booking with the legal document versions, billing and an idempotency key', async () => {
    const { fixture, form, flow } = await mount();
    fill(form);
    const router = TestBed.inject(Router);

    await submit(fixture, fixture);

    const call = mock.calls.find((item) => item.path === '/public/bookings');
    expect(call?.headers.get('idempotency-key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(call?.body).toMatchObject({
      holdToken: 'hold-1',
      currency: 'USD',
      adults: 2,
      children: 1,
      customer: { firstName: 'Ana', lastName: 'Perez', email: 'ana@example.com', country: 'PE', locale: 'en' },
      billing: { docType: 'BOLETA', name: 'Ana Perez', idDocType: 'DNI', idDocNumber: '12345678', email: 'ana@example.com' },
      paymentKind: 'FULL',
      acceptedLegalDocumentIds: [LEGAL_IDS.TERMS, LEGAL_IDS.PRIVACY, LEGAL_IDS.CANCELLATION],
      locale: 'en',
    });
    expect((call?.body as { passengers: unknown[] }).passengers).toHaveLength(3);
    expect((call?.body as { passengers: unknown[] }).passengers[1]).toEqual({ firstName: 'Pax1', lastName: 'Perez', idDocType: 'DNI', idDocNumber: '12345671' });
    expect(call?.body).not.toHaveProperty('attribution');
    expect(call?.body).not.toHaveProperty('anonymousId');
    expect(call?.body).not.toHaveProperty('turnstileToken');

    // Payment opens on this same page: no navigation, the data stays (read-only) and the button keeps paying.
    expect(router.url).not.toContain('/checkout/payment');
    expect(fixture.nativeElement.querySelector('app-payment-step')).not.toBeNull();
    expect(form.controls.customer.disabled).toBe(true);
    // The booking was created for the full price: switching to the deposit now would show one amount and charge another.
    expect((fixture.nativeElement.querySelector('#k-full') as HTMLElement).closest('fieldset')?.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('#checkout-tour')?.textContent).toContain('Dune buggy');
    expect(fixture.nativeElement.querySelector('#checkout-view-booking')?.getAttribute('href')).toContain('/booking/DES-2026-0001');
    expect(flow.hold()).toBeNull();
    expect(flow.remembered('DES-2026-0001')).toEqual({ accessToken: 'access-1' });
    expect(flow.unpaid()).toBe('DES-2026-0001');
    expect(mock.calls.filter((item) => item.path === '/public/bookings')).toHaveLength(1);
    expect(track).toHaveBeenCalledWith('begin_checkout', {
      currency: 'USD',
      value: 158,
      items: [expect.objectContaining({ item_id: 'dune-buggy', item_variant: 'PRIVATE', quantity: 3 })],
      event_id: 'DES-2026-0001',
    });
  });

  it('labels the button with the amount paid today', async () => {
    const { fixture, form } = await mount();
    await payStep(fixture);
    const button = () => (fixture.nativeElement.querySelector('#checkout-submit') as HTMLElement).textContent?.trim();
    expect(button()).toMatch(/^Pay US\$\s158$/);

    form.controls.paymentKind.setValue('DEPOSIT');
    await settle(fixture);
    expect(button()).toMatch(/^Pay US\$\s31\.60 now$/);
    expect(fixture.nativeElement.querySelector('#checkout-today')?.textContent).toMatch(/US\$\s31\.60/);
  });

  it('leads a reload back to the payment of the booking it created', async () => {
    const flow = TestBed.inject(BookingFlow);
    flow.remember('DES-2026-0001', { accessToken: 'access-1' });
    flow.markUnpaid('DES-2026-0001');
    const { fixture } = await mount({}, false);

    expect(fixture.nativeElement.querySelector('#checkout-unpaid')?.textContent).toContain('DES-2026-0001');
    expect(fixture.nativeElement.querySelector('a[href$="/checkout/payment/DES-2026-0001"]')).not.toBeNull();
  });

  it('uses the singular for a party of one adult', async () => {
    const { fixture } = await mount({}, true, { adults: 1, children: 0 });

    expect(fixture.nativeElement.textContent).toContain('1 adult');
    expect(fixture.nativeElement.textContent).not.toContain('1 adults');
  });

  it('checks the phone against its country and sends it in international format', async () => {
    const { fixture, form } = await mount();
    fill(form);
    form.controls.customer.controls.phone.setValue('123');
    await submit(fixture, fixture);
    expect(mock.calls.some((item) => item.path === '/public/bookings')).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-country]')?.getAttribute('data-country')).toBe('PE');

    form.controls.customer.controls.phone.setValue('987 654 321');
    await submit(fixture, fixture);
    expect(mock.calls.find((item) => item.path === '/public/bookings')?.body).toMatchObject({
      customer: { phone: '+51987654321' },
    });
  });

  it('starts with the payment chosen on the tour page', async () => {
    const { fixture, form } = await mount({}, true, { paymentKind: 'DEPOSIT' });
    await payStep(fixture);

    expect(form.controls.paymentKind.value).toBe('DEPOSIT');
    expect((fixture.nativeElement.querySelector('#k-deposit') as HTMLInputElement).checked).toBe(true);
  });

  it('sends attribution only when marketing consent was given', async () => {
    const consent = TestBed.inject(ConsentService);
    consent.init();
    TestBed.inject(AttributionService).capture();
    consent.save({ analytics: true, marketing: true });
    const { fixture, form } = await mount();
    fill(form);

    await submit(fixture, fixture);

    expect(mock.calls.find((item) => item.path === '/public/bookings')?.body).toMatchObject({
      attribution: { landingPath: expect.any(String) },
    });
  });

  it('sends the cookie-consent id as anonymousId so the API can match the consent record', async () => {
    const consent = TestBed.inject(ConsentService);
    consent.init();
    consent.save({ analytics: false, marketing: false });
    const id = consent.anonymousId();
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const { fixture, form } = await mount();
    fill(form);

    await submit(fixture, fixture);

    expect(mock.calls.find((item) => item.path === '/public/bookings')?.body).toMatchObject({ anonymousId: id });
  });

  it('sends a factura with a RUC and requires an address', async () => {
    const { fixture, form } = await mount();
    (fixture.componentInstance as unknown as CheckoutInternals).setBillingMode('factura');
    fill(form, { docType: 'FACTURA', idDocType: 'RUC', idDocNumber: '20123456789' });
    form.controls.billing.controls.address.setValue('');
    await submit(fixture, fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('#checkout-billing-lead')?.textContent).toContain('factura');
    expect(mock.calls.some((item) => item.path === '/public/bookings')).toBe(false);
    expect(fixture.nativeElement.querySelector('label[for="b-address"] .text-tierra')).not.toBeNull();

    form.controls.billing.controls.address.setValue('Av. Lima 123');
    await submit(fixture, fixture);
    expect(mock.calls.find((item) => item.path === '/public/bookings')?.body).toMatchObject({
      billing: { docType: 'FACTURA', idDocType: 'RUC', idDocNumber: '20123456789', address: 'Av. Lima 123' },
    });
  });

  it('asks each passenger for a document that fits its type, a passport by default from abroad', async () => {
    const { fixture, form } = await mount();
    fill(form);
    form.controls.passengers.at(2).patchValue({ idDocNumber: '12' });
    (fixture.componentInstance as unknown as { next(): void }).next();
    await settle(fixture);
    expect((fixture.componentInstance as unknown as CheckoutInternals).step()).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('does not match the type');

    form.controls.customer.patchValue({ country: 'AR' });
    expect(form.controls.passengers.at(0).controls.idDocType.value).toBe('PASSPORT');
  });

  describe('receipt (RCP art. 8)', () => {
    const rules = { depositPercent: 30, availabilityMonths: 3, adultsMin: 1, childrenMin: 0, peopleMax: 12, anonymousBoletaMaxCents: 70000 };
    const inPen = (totalCents: number) => ({ currency: 'PEN' as const, quote: { ...QUOTE, totalCents } });

    it('asks for nothing in PEN up to the cap and books without billing', async () => {
      loadPublicApi(TestBed, { rules });
      const { fixture, form } = await mount({}, true, inPen(36000));
      fill(form);
      await payStep(fixture);
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('#checkout-billing-lead')?.textContent).toContain('We email you your electronic receipt.');
      expect(host.querySelector('#b-number')).toBeNull();

      await submit(fixture, fixture);
      const body = mock.calls.find((item) => item.path === '/public/bookings')?.body as Record<string, unknown>;
      expect(body).toBeDefined();
      expect(body['billing']).toBeUndefined();
    });

    it('puts the contact name and the document on the boleta when asked', async () => {
      loadPublicApi(TestBed, { rules });
      const { fixture, form } = await mount({}, true, inPen(36000));
      (fixture.componentInstance as unknown as CheckoutInternals).setBillingMode('named');
      fill(form, { idDocNumber: '87654321' });
      await submit(fixture, fixture);
      expect(mock.calls.find((item) => item.path === '/public/bookings')?.body).toMatchObject({
        billing: { docType: 'BOLETA', name: 'Ana Perez', idDocType: 'DNI', idDocNumber: '87654321' },
      });
    });

    it('requires the document above the cap and in USD, and says why', async () => {
      loadPublicApi(TestBed, { rules });
      const { fixture } = await mount({}, true, inPen(72000));
      await payStep(fixture);
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('#checkout-billing-lead')?.textContent).toContain('with your ID on it');
      expect(host.querySelector('#b-number')).not.toBeNull();
      const named = host.querySelector('hlm-checkbox[inputid="b-named"], hlm-checkbox:has(#b-named)');
      expect(named?.hasAttribute('data-disabled')).toBe(true);
      expect(named?.querySelector('span')).not.toBeNull(); // the tick
    });
  });

  it('does not submit with a document number that does not fit its type or unaccepted terms', async () => {
    const { fixture, form } = await mount();
    fill(form, { idDocNumber: '123' });
    await submit(fixture, fixture);
    expect(mock.calls.some((item) => item.path === '/public/bookings')).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('does not match the type');

    fill(form);
    form.controls.accept.setValue(false);
    await submit(fixture, fixture);
    expect(mock.calls.some((item) => item.path === '/public/bookings')).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('You need to accept this to continue');
  });

  it('refuses to book when the API publishes no legal documents', async () => {
    const { fixture, form } = await mount({ 'GET /public/legal-documents/current': () => ({ body: { data: [] } }) });
    fill(form);
    await submit(fixture, fixture);

    expect(fixture.nativeElement.querySelector('#checkout-legal-error')).not.toBeNull();
    expect(mock.calls.some((item) => item.path === '/public/bookings')).toBe(false);
  });

  it('keeps the same idempotency key after a network failure and drops it after an API answer', async () => {
    let attempt = 0;
    const { fixture, form } = await mount({
      'POST /public/bookings': () => {
        attempt += 1;
        if (attempt === 1) {
          throw new TypeError('offline');
        }
        return attempt === 2
          ? { status: 422, body: { statusCode: 422, error: 'Unprocessable', message: 'bad' } }
          : created();
      },
    });
    fill(form);

    await submit(fixture, fixture);
    await submit(fixture, fixture);
    await submit(fixture, fixture);

    const keys = mock.calls.filter((item) => item.path === '/public/bookings').map((item) => item.headers.get('idempotency-key'));
    expect(keys).toHaveLength(3);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('tells the visitor when the hold expired or seats were taken', async () => {
    const { fixture, form } = await mount({
      'POST /public/bookings': () => ({ status: 410, body: { statusCode: 410, error: 'Gone', message: 'expired' } }),
    });
    fill(form);
    await submit(fixture, fixture);

    expect(fixture.nativeElement.querySelector('#checkout-error')?.textContent).toContain('hold expired');
  });

  it('replaces the form with a message once the countdown reaches zero', async () => {
    const { fixture, flow } = await mount();
    flow.hold.set({ token: 'hold-1', departureId: DEPARTURE_ID, seats: 3, expiresAt: new Date(Date.now() - 1000).toISOString() });
    await settle(fixture);

    expect(fixture.nativeElement.querySelector('#checkout-expired')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });
});

describe('fullName', () => {
  it('joins the names without stray spaces for the boleta', () => {
    expect(fullName(' Mateo ', ' vilchez')).toBe('Mateo vilchez');
    expect(fullName('Ana  María', '')).toBe('Ana María');
    expect(fullName(undefined, null)).toBe('');
  });
});
