import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { HlmCardImports } from '@spartan-ng/helm/card';
import type { PublicBooking } from '../../core/api/booking-api';
import { formatMoney, limaDateLine, limaTime } from '../../core/booking/format';
import { CatalogService } from '../../core/catalog/catalog';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

/**
 * A booking as the payment page and "my booking" show it: photo, tour, date, format and party,
 * meeting point, and total / paid / pending. Same look as the checkout summary.
 */
@Component({
  selector: 'app-booking-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, TranslatePipe, HlmCardImports],
  host: { class: 'block' },
  template: `
    @let b = booking();
    <section hlmCard [attr.aria-label]="'checkout.summary.heading' | translate: i18n.locale()">
      <div hlmCardContent class="flex flex-col gap-4 text-sm">
        <div class="flex items-start gap-3">
          @if (tour()?.image; as src) {
            <img [ngSrc]="src" alt="" width="80" height="80" class="size-16 shrink-0 object-cover sm:size-20" />
          }
          <div class="flex min-w-0 flex-col gap-1">
            <p class="font-heading text-lg leading-tight" id="booking-card-tour">{{ title() }}</p>
            <p>{{ date() }} · {{ time() }}</p>
            <p class="text-muted-foreground" id="booking-card-format">{{ 'myBooking.format.' + b.format | translate: i18n.locale() }} · {{ people() }}</p>
          </div>
        </div>
        @if (b.meetingPoint) {
          <p><span class="text-muted-foreground">{{ 'myBooking.meeting' | translate: i18n.locale() }}:</span> {{ b.meetingPoint }}</p>
        }
        <dl class="border-border flex flex-col gap-1.5 border-t pt-4">
          <div class="flex justify-between gap-3">
            <dt class="text-muted-foreground">{{ 'booking.total' | translate: i18n.locale() }}</dt>
            <dd class="tabular-nums">{{ money(b.totalCents) }}</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-muted-foreground">{{ 'myBooking.paid' | translate: i18n.locale() }}</dt>
            <dd class="tabular-nums" id="booking-card-paid">{{ money(b.paidCents) }}</dd>
          </div>
          <div class="flex justify-between gap-3 text-base font-medium">
            <dt>{{ 'myBooking.pending' | translate: i18n.locale() }}</dt>
            <dd class="tabular-nums" id="booking-card-pending">{{ money(b.pendingCents) }}</dd>
          </div>
        </dl>
      </div>
    </section>
  `,
})
export class BookingCard {
  readonly booking = input.required<PublicBooking>();
  protected readonly i18n = inject(I18nService);
  private readonly catalog = inject(CatalogService);

  protected readonly tour = computed(() => this.catalog.tourById(this.booking().tourSlug));
  protected readonly title = computed(() => {
    const tour = this.tour();
    return tour ? this.i18n.t(tour.titleKey) : this.booking().tourSlug;
  });
  protected readonly date = computed(() => limaDateLine(this.booking().startsAt, this.i18n.locale()));
  protected readonly time = computed(() => limaTime(this.booking().startsAt, this.i18n.locale()));
  /** `1 adulto · 2 niños`, singular or plural as the numbers ask. */
  protected readonly people = computed(() => {
    const { adults = 0, children = 0 } = this.booking();
    const part = (n: number, one: string, many: string) => `${n} ${this.i18n.t(n === 1 ? one : many)}`;
    const adultsPart = part(adults, 'tour.adult', 'tour.adults');
    return children ? `${adultsPart} · ${part(children, 'tour.child', 'tour.children')}` : adultsPart;
  });

  protected money(cents: number): string {
    return formatMoney(cents, this.booking().currency, this.i18n.locale());
  }
}
