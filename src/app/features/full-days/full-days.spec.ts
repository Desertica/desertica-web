import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNativeDateAdapter } from '@spartan-ng/brain/date-time';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import type { PublicFullDayPlan } from '../../core/api/booking-api';
import { QUOTE, departure } from '../../testing/booking-fixtures';
import { CartService } from '../../core/booking/cart';
import { mockApi } from '../../testing/mock-api';
import { settle } from '../../testing/settle';
import { FullDays } from './full-days';

const MORNING = '00000000-0000-4000-8000-000000000001';
const AFTERNOON = '00000000-0000-4000-8000-000000000002';
const DEP_1 = '00000000-0000-4000-8000-0000000000a1';
const DEP_2 = '00000000-0000-4000-8000-0000000000a2';

const block = (id: string, position: number, slug: string, start: string) => ({
  id,
  position,
  name: { es: `Bloque ${position}`, en: `Block ${position}` },
  destination: 'paracas',
  startTime: start,
  endTime: '23:00',
  optional: true,
  transfer: 'INCLUDED' as const,
  transferMinutes: 60,
  tours: [{ slug }],
});

const PLAN: PublicFullDayPlan = {
  slug: 'paracas-huacachina',
  discountPercent: 10,
  minTours: 2,
  blocks: [block(MORNING, 1, 'ballestas', '07:00'), block(AFTERNOON, 2, 'dune-buggy', '15:00')],
};

describe('FullDays', () => {
  let mock: ReturnType<typeof mockApi>;

  beforeEach(async () => {
    mock = mockApi({
      'GET /public/full-day-plans': () => ({ body: { data: [PLAN] } }),
      'GET /public/full-day-plans/*/availability': () => ({
        body: {
          data: [
            {
              blockId: MORNING,
              departures: [
                {
                  ...departure('2030-01-01T12:00:00.000Z'),
                  departureId: DEP_1,
                  tourSlug: 'ballestas',
                },
              ],
            },
            {
              blockId: AFTERNOON,
              departures: [
                {
                  ...departure('2030-01-01T20:00:00.000Z'),
                  departureId: DEP_2,
                  tourSlug: 'dune-buggy',
                },
              ],
            },
          ],
        },
      }),
      'POST /public/full-day-quotes': () => ({
        body: {
          currency: 'USD',
          toursCents: 31600,
          discountCents: 3160,
          transferCents: 0,
          totalCents: 28440,
          depositCents: 5688,
          segments: [
            {
              blockId: MORNING,
              departureId: DEP_1,
              tourSlug: 'ballestas',
              startsAt: '2030-01-01T12:00:00.000Z',
              quote: QUOTE,
              discountCents: 1580,
              transferCents: 0,
            },
            {
              blockId: AFTERNOON,
              departureId: DEP_2,
              tourSlug: 'dune-buggy',
              startsAt: '2030-01-01T20:00:00.000Z',
              quote: QUOTE,
              discountCents: 1580,
              transferCents: 0,
            },
          ],
        },
      }),
    });
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'cart', children: [] }]),
        provideSpartanHlm(),
        provideNativeDateAdapter(),
      ],
    }).compileComponents();
  });

  afterEach(() => mock.restore());

  const mount = async () => {
    const fixture = TestBed.createComponent(FullDays);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const cards = () => [...el.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')];
    const text = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
    return { fixture, el, cards, text };
  };

  it('shows one card per tour and asks for enough tours before booking', async () => {
    const { el, cards, text } = await mount();
    expect(cards()).toHaveLength(2);
    expect(text()).toContain('Pick 2 or more tours for 10% off.');
    expect(el.querySelector<HTMLButtonElement>('#full-day-book')?.disabled).toBe(true);
  });

  it('quotes the picked tours and enables booking once the day has enough of them', async () => {
    const { fixture, el, cards, text } = await mount();
    cards()[0]!.click();
    await settle(fixture);
    expect(text()).toContain('1 tour ');

    cards()[1]!.click();
    await settle(fixture);
    const quoted = mock.calls.filter((c) => c.path.endsWith('/full-day-quotes')).at(-1);
    expect(quoted?.body).toMatchObject({
      planSlug: 'paracas-huacachina',
      segments: [
        { blockId: MORNING, departureId: DEP_1 },
        { blockId: AFTERNOON, departureId: DEP_2 },
      ],
    });
    expect(el.querySelector('#full-day-total')?.textContent).toContain('284.40');
    expect(el.querySelector<HTMLButtonElement>('#full-day-book')?.disabled).toBe(false);
  });

  it('keeps the day in the cart and opens it again to change it', async () => {
    sessionStorage.clear();
    const { fixture, el, cards } = await mount();
    cards()[0]!.click();
    cards()[1]!.click();
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('#full-day-add')!.click();
    await settle(fixture);

    const cart = TestBed.inject(CartService);
    const [item] = cart.items();
    expect(item?.fullDay?.tours.map((t) => t.departureId)).toEqual([DEP_1, DEP_2]);
    expect(item?.quote.totalCents).toBe(28440);

    const again = TestBed.createComponent(FullDays);
    again.componentRef.setInput('edit', DEP_1);
    await settle(again);
    const page = again.nativeElement as HTMLElement;
    expect(page.querySelector('#full-day-book')?.textContent).toContain('Save changes');
    expect(page.querySelector('#full-day-add')).toBeNull();
    expect(
      [...page.querySelectorAll('button[aria-pressed]')].map((b) => b.getAttribute('aria-pressed')),
    ).toEqual(['true', 'true']);
  });
});
