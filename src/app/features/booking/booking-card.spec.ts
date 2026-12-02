import { TestBed } from '@angular/core/testing';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import type { PublicBooking } from '../../core/api/booking-api';
import { BookingCard } from './booking-card';

const booking = (over: Partial<PublicBooking> = {}): PublicBooking =>
  ({
    reference: 'DST-1',
    status: 'PENDING_PAYMENT',
    tourSlug: 'dune-buggy',
    startsAt: '2026-12-02T14:00:00.000Z',
    adults: 1,
    children: 0,
    currency: 'USD',
    totalCents: 4500,
    paidCents: 1350,
    pendingCents: 3150,
    format: 'SHARED',
    paymentOptions: [],
    ...over,
  }) as PublicBooking;

describe('BookingCard', () => {
  const mount = (value: PublicBooking) => {
    TestBed.configureTestingModule({ providers: [provideSpartanHlm()] });
    const fixture = TestBed.createComponent(BookingCard);
    fixture.componentRef.setInput('booking', value);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  };

  it('shows the date with a capital, the party in singular or plural, and what is paid and pending', () => {
    const text = mount(booking());
    expect(text).toMatch(/Wednesday, December 2, 2026/);
    expect(text).toContain('1 adult');
    expect(text).not.toContain('1 adults');
    expect(text).toMatch(/Paid\s*US\$ 13\.50/);
    expect(text).toMatch(/Pending\s*US\$ 31\.50/);
  });

  it('adds the children when there are some', () => {
    expect(mount(booking({ adults: 2, children: 1 }))).toContain('2 adults · 1 child');
  });
});
