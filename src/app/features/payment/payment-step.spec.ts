import { TestBed } from '@angular/core/testing';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { AnalyticsService } from '../../core/analytics/analytics';
import type { PayTarget, PaymentKind, PaymentOption } from '../../core/api/booking-api';
import {
  DEFAULT_PUBLIC_CONFIG,
  PUBLIC_CONFIG,
  type PublicConfig,
} from '../../core/config/public-config';
import {
  CulqiLoader,
  type CulqiCheckout,
  type CulqiCheckoutConfig,
  type CulqiGlobals,
} from '../../core/payments/culqi-loader';
import { publicBooking } from '../../testing/booking-fixtures';
import { stubMatchMedia } from '../../testing/match-media';
import { mockApi } from '../../testing/mock-api';
import { settle } from '../../testing/settle';
import { PAYMENT_POLLING, PaymentStep, type PaymentOutcome } from './payment-step';

const BOOKING: PayTarget = { type: 'booking', reference: 'DES-2026-0001', accessToken: 'access-1' };
const AMOUNTS: Partial<Record<PaymentKind, number>> = { FULL: 15800, DEPOSIT: 3160 };
const CULQI_ONLY: PaymentOption[] = [{ provider: 'CULQI', kinds: ['FULL', 'DEPOSIT'] }];
const PAID = publicBooking({ status: 'CONFIRMED', paidCents: 3160, pendingCents: 12640 });

/** Culqi Checkout Custom and Culqi 3DS stand-ins. */
function fakeCulqi() {
  const checkout: CulqiCheckout = { open: vi.fn(), close: vi.fn() };
  /** What `new CulqiCheckout(key, config)` was called with, one entry per window. */
  const built: { publicKey: string; config: CulqiCheckoutConfig }[] = [];
  const Checkout = vi.fn(function (publicKey: string, config: CulqiCheckoutConfig) {
    built.push({ publicKey, config });
    checkout.token = undefined;
    return checkout;
  }) as unknown as CulqiGlobals['Checkout'];
  const threeDS: CulqiGlobals['threeDS'] = {
    publicKey: '',
    options: {},
    settings: { charge: { totalAmount: 0, returnUrl: '', currency: 'PEN' }, card: { email: '' } },
    generateDevice: vi.fn(async () => 'device-1'),
    initAuthentication: vi.fn(),
    reset: vi.fn(),
  };
  return {
    checkout,
    built,
    threeDS,
    load: vi.fn(async () => ({ Checkout, threeDS, logo: 'data:image/png;base64,bWFyaw==' })),
    /** What Culqi does when its window yields a token. */
    emitToken: () => {
      checkout.token = { id: 'tkn_test_1', email: 'ana@example.com' };
      checkout.culqi?.();
    },
  };
}

describe('PaymentStep', () => {
  let mock: ReturnType<typeof mockApi> | undefined;
  const track = vi.fn();
  let culqi = fakeCulqi();

  const setup = async (config: Partial<PublicConfig> = { culqiPublicKey: 'pk_test_abc' }) => {
    track.mockReset();
    culqi = fakeCulqi();
    stubMatchMedia(() => false);
    await TestBed.configureTestingModule({
      providers: [
        provideSpartanHlm(),
        { provide: AnalyticsService, useValue: { track } },
        { provide: PUBLIC_CONFIG, useValue: { ...DEFAULT_PUBLIC_CONFIG, ...config } },
        { provide: CulqiLoader, useValue: { load: culqi.load } },
        { provide: PAYMENT_POLLING, useValue: { intervalMs: 1, timeoutMs: 40 } },
      ],
    }).compileComponents();
  };

  afterEach(() => mock?.restore());

  const mount = async (
    options: {
      target?: PayTarget;
      currency?: 'USD' | 'PEN';
      options?: PaymentOption[];
      paidBefore?: number;
      preset?: PaymentKind;
      email?: string;
    } = {},
  ) => {
    const fixture = TestBed.createComponent(PaymentStep);
    const outcomes: PaymentOutcome[] = [];
    fixture.componentInstance.settled.subscribe((outcome) => outcomes.push(outcome));
    fixture.componentRef.setInput('target', options.target ?? BOOKING);
    fixture.componentRef.setInput('currency', options.currency ?? 'USD');
    fixture.componentRef.setInput('options', options.options ?? CULQI_ONLY);
    fixture.componentRef.setInput('amounts', AMOUNTS);
    fixture.componentRef.setInput('reference', 'DES-2026-0001');
    fixture.componentRef.setInput('paidBefore', options.paidBefore ?? 0);
    fixture.componentRef.setInput('preset', options.preset ?? null);
    fixture.componentRef.setInput('email', options.email ?? null);
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const click = async (selector: string) => {
      (root.querySelector(selector) as HTMLElement).click();
      await settle(fixture, 10);
    };
    return { fixture, root, outcomes, click };
  };

  describe('gateway choice', () => {
    it('offers what the API allows, in USD and PEN, and hides Culqi without its key', async () => {
      await setup();
      const usd = await mount();
      expect(usd.root.querySelector('#payment-bank-note')?.textContent).toContain('Culqi');
    expect(usd.root.querySelector('#provider-CULQI')).toBeNull();
      expect(usd.root.textContent).toMatch(/Full amount\s*US\$\s158/);
      expect(usd.root.textContent).toMatch(/Deposit\s*US\$\s31\.60/);
      TestBed.resetTestingModule();

      await setup();
      const pen = await mount({ currency: 'PEN' });
      expect(pen.root.querySelector('#payment-bank-note')?.textContent).toContain('Culqi');
    expect(pen.root.querySelector('#provider-CULQI')).toBeNull();
      TestBed.resetTestingModule();

      await setup({ culqiPublicKey: null });
      const noKey = await mount();
      expect(noKey.root.textContent).not.toContain('Culqi');
    });

    it('says so when there is nothing to pay with', async () => {
      await setup({ culqiPublicKey: null });
      const { root } = await mount({ options: [] });
      expect(root.querySelector('#payment-no-options')).not.toBeNull();
    });
  });

  describe('inside the checkout (preset amount)', () => {
    it('draws the card form at once for the chosen amount, with no choice of its own', async () => {
      await setup();
      const { root } = await mount({ preset: 'DEPOSIT', email: 'ana@example.com' });

      expect(culqi.checkout.open).toHaveBeenCalledTimes(1);
      expect(culqi.built.at(-1)?.config.settings).toMatchObject({ amount: 3160 });
      // The page knows the e-mail, so Culqi does not ask for it again.
      expect(culqi.built.at(-1)?.config.client).toEqual({ email: 'ana@example.com' });
      expect(culqi.built.at(-1)?.config.appearance).toMatchObject({ hiddenEmail: true });
      expect(root.querySelector('#culqi-checkout')).not.toBeNull();
      expect(root.querySelector('[name="payment-kind"]')).toBeNull();
    });

    it('keeps a way out when the payment fails: try again or WhatsApp', async () => {
      await setup();
      mock = mockApi({
        'POST /public/bookings/*/payments/culqi-charge': () => ({ status: 201, body: { paymentId: '6f9619ff-8b86-4011-b42d-00c04fc964ff', status: 'FAILED' } }),
      });
      const { fixture, root } = await mount({ preset: 'FULL' });
      culqi.emitToken();
      await settle(fixture, 10);

      expect(root.querySelector('#payment-error')).not.toBeNull();
      expect(root.querySelector('#payment-help')?.textContent).toContain('try again');
      // A fresh card form is drawn for the next attempt.
      expect(culqi.checkout.open).toHaveBeenCalledTimes(2);
    });
  });

  describe('Culqi', () => {
    const chargeBody = (status: string, extra: object = {}) => ({
      status: 201,
      body: { paymentId: '6f9619ff-8b86-4011-b42d-00c04fc964ff', status, ...extra },
    });

    it('draws Culqi in the page with the amount in minor units and sends the token to the API', async () => {
      await setup();
      let reads = 0;
      mock = mockApi({
        'POST /public/bookings/*/payments/culqi-charge': () => chargeBody('SUCCEEDED'),
        'GET /public/bookings/*': () => ({ body: reads++ < 1 ? publicBooking() : PAID }),
      });
      const { root, click, outcomes } = await mount();
      expect(culqi.built.at(-1)?.config.settings.amount).toBe(15800);
      // A new amount draws a new form.
      await click('#kind-DEPOSIT');
      expect(culqi.threeDS.publicKey).toBe('pk_test_abc');

      const window = culqi.built.at(-1)!;
      expect(window.publicKey).toBe('pk_test_abc');
      expect(window.config.settings).toEqual({
        title: 'Desértica',
        currency: 'USD',
        amount: 3160,
      });
      expect(window.config.options).toMatchObject({
        modal: false,
        container: '#culqi-checkout',
        paymentMethods: { tarjeta: true, yape: false },
      });
      expect(window.config.appearance).toMatchObject({
        menuType: 'sidebar',
        logo: 'data:image/png;base64,bWFyaw==',
        defaultStyle: { bannerColor: '#5a6b3e', menuColor: '#a64e34' },
      });
      expect(window.config.client).toBeUndefined();
      expect(culqi.checkout.open).toHaveBeenCalled();
      expect(track).not.toHaveBeenCalled();

      culqi.emitToken();
      expect(track).toHaveBeenCalledWith(
        'add_payment_info',
        expect.objectContaining({ payment_type: 'culqi', value: 31.6 }),
      );
      await vi.waitFor(() => expect(root.querySelector('#payment-success')).not.toBeNull());

      const charge = mock.calls.find((call) => call.path.endsWith('/culqi-charge'));
      expect(charge?.path).toBe('/public/bookings/DES-2026-0001/payments/culqi-charge');
      expect(charge?.body).toEqual({
        kind: 'DEPOSIT',
        token: 'tkn_test_1',
        email: 'ana@example.com',
        deviceId: 'device-1',
      });
      expect(charge?.headers.get('x-booking-token')).toBe('access-1');
      expect(culqi.checkout.close).toHaveBeenCalled();
      expect(outcomes[0]).toMatchObject({ status: 'confirmed' });
      expect(root.querySelector('#payment-success')).not.toBeNull();
    });

    it('runs the 3DS challenge when the API asks for it and repeats the charge with its parameters', async () => {
      await setup();
      let charges = 0;
      let reads = 0;
      mock = mockApi({
        'POST /public/bookings/*/payments/culqi-charge': () =>
          charges++ === 0
            ? chargeBody('REQUIRES_ACTION', { action: { type: 'THREE_DS', parameters: {} } })
            : chargeBody('SUCCEEDED'),
        'GET /public/bookings/*': () => ({ body: reads++ < 1 ? publicBooking() : PAID }),
      });
      const { outcomes } = await mount();
      culqi.emitToken();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(culqi.threeDS.initAuthentication).toHaveBeenCalledWith('tkn_test_1');
      expect(culqi.threeDS.settings).toEqual({
        charge: {
          totalAmount: 15800,
          returnUrl: `${location.origin}/payment/3ds`,
          currency: 'USD',
        },
        card: { email: 'ana@example.com' },
      });
      // A message from another origin is ignored.
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { parameters3DS: { eci: 'x' } },
          origin: 'https://evil.example',
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(mock.calls.filter((call) => call.path.endsWith('/culqi-charge'))).toHaveLength(1);

      window.dispatchEvent(
        new MessageEvent('message', {
          data: { parameters3DS: { eci: '05' } },
          origin: location.origin,
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 30));

      const calls = mock.calls.filter((call) => call.path.endsWith('/culqi-charge'));
      expect(calls).toHaveLength(2);
      expect(calls[1]?.body).toEqual({
        kind: 'FULL',
        token: 'tkn_test_1',
        email: 'ana@example.com',
        paymentId: '6f9619ff-8b86-4011-b42d-00c04fc964ff',
        deviceId: 'device-1',
        authentication3DS: { eci: '05' },
      });
      expect(calls[1]?.headers.get('idempotency-key')).not.toBe(
        calls[0]?.headers.get('idempotency-key'),
      );
      expect(culqi.threeDS.reset).toHaveBeenCalled();
      expect(outcomes[0]?.status).toBe('confirmed');
    });

    it('tells Culqi 3DS the booking currency (soles)', async () => {
      await setup();
      mock = mockApi({
        'POST /public/bookings/*/payments/culqi-charge': () =>
          chargeBody('REQUIRES_ACTION', { action: { type: 'THREE_DS', parameters: {} } }),
      });
      await mount({ currency: 'PEN' });
      culqi.emitToken();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(culqi.threeDS.settings.charge).toMatchObject({ totalAmount: 15800, currency: 'PEN' });
    });

    it('reports a failed charge with the gateway message and does not poll', async () => {
      await setup();
      mock = mockApi({
        'POST /public/bookings/*/payments/culqi-charge': () =>
          chargeBody('FAILED', { failureMessage: 'Insufficient funds' }),
      });
      const { root, outcomes } = await mount();
      culqi.emitToken();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(root.querySelector('#payment-error')?.textContent).toContain('Insufficient funds');
      expect(outcomes).toHaveLength(0);
      expect(mock.calls.some((call) => call.method === 'GET')).toBe(false);
    });

    it('treats a closed 3DS window as a cancelled attempt', async () => {
      await setup();
      mock = mockApi({
        'POST /public/bookings/*/payments/culqi-charge': () =>
          chargeBody('REQUIRES_ACTION', { action: { type: 'THREE_DS' } }),
      });
      const { root, fixture } = await mount();
      culqi.emitToken();
      await new Promise((resolve) => setTimeout(resolve, 20));

      // Culqi calls this when the visitor closes the challenge window.
      (culqi.threeDS.options['closeModalAction'] as () => void)();
      await settle(fixture);
      expect(root.querySelector('#payment-error')?.textContent).toContain(
        'verification was cancelled',
      );
      expect(culqi.checkout.open).toHaveBeenCalledTimes(2);

      // A message that arrives after the window was closed must not repeat the charge.
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { parameters3DS: { eci: '05' } },
          origin: location.origin,
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(mock?.calls.filter((call) => call.path.endsWith('/culqi-charge'))).toHaveLength(1);
    });
  });

  describe('payment link', () => {
    it('charges a Culqi token against the link without a kind or booking token, and ends as pending', async () => {
      await setup();
      mock = mockApi({
        'POST /public/payment-links/*/culqi-charge': () => ({
          status: 201,
          body: { paymentId: '6f9619ff-8b86-4011-b42d-00c04fc964ff', status: 'SUCCEEDED' },
        }),
      });
      const { root, outcomes } = await mount({
        target: { type: 'link', token: 'link-token-1' },
        options: [{ provider: 'CULQI', kinds: ['FULL'] }],
      });
      culqi.emitToken();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(mock.calls[0]?.path).toBe('/public/payment-links/link-token-1/culqi-charge');
      expect(mock.calls[0]?.body).toEqual({
        token: 'tkn_test_1',
        email: 'ana@example.com',
        deviceId: 'device-1',
      });
      expect(mock.calls[0]?.headers.get('x-booking-token')).toBeNull();
      // A link carries no booking token, so the page cannot read the booking back.
      expect(mock.calls.every((call) => call.method === 'POST')).toBe(true);
      expect(outcomes).toEqual([{ status: 'pending' }]);
      expect(root.querySelector('#payment-pending')).not.toBeNull();
    });
  });
});
