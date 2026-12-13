import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSheetImports } from '@spartan-ng/helm/sheet';
import type { BookingSelection } from '../../core/booking/booking-flow';
import { CatalogService } from '../../core/catalog/catalog';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { BookingPanel } from './booking-panel';

let nextId = 0;

/**
 * "Change date or people" for an item already chosen: the tour page's booking form opens in a side sheet with the
 * item picked, so the visitor never leaves the cart or the checkout to change it.
 */
@Component({
  selector: 'app-change-selection',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmSheetImports, HlmButton, NgIcon, TranslatePipe, BookingPanel],
  providers: [provideIcons({ lucideX })],
  template: `
    @if (tour(); as current) {
      <hlm-sheet #sheet="hlmSheet" side="right">
        <button
          hlmBtn
          hlmSheetTrigger
          type="button"
          side="right"
          [variant]="variant()"
          [size]="size()"
          [class]="buttonClass()"
          [id]="triggerId()"
        >
          {{ labelKey() | translate: i18n.locale() }}
        </button>
        <hlm-sheet-content
          *hlmSheetPortal
          [showCloseButton]="false"
          class="flex flex-col gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        >
          <div class="border-border flex items-start justify-between gap-3 border-b px-6 py-4">
            <div class="min-w-0">
              <h2 hlmSheetTitle class="font-heading text-xl">
                {{ 'booking.changeTitle' | translate: i18n.locale() }}
              </h2>
              <p hlmSheetDescription class="text-muted-foreground text-sm">
                {{ current.titleKey | translate: i18n.locale() }}
              </p>
            </div>
            <button
              hlmBtn
              hlmSheetClose
              type="button"
              variant="ghost"
              size="icon-sm"
              class="-me-2 shrink-0"
              [attr.aria-label]="'a11y.close' | translate: i18n.locale()"
            >
              <ng-icon name="lucideX" aria-hidden="true" />
            </button>
          </div>
          <div class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
            <app-booking-panel
              class="flex flex-1 flex-col"
              [tour]="current"
              [editing]="item()"
              [holdOnSave]="holdOnSave()"
              (saved)="changed.emit($event); sheet.close()"
            />
          </div>
        </hlm-sheet-content>
      </hlm-sheet>
    }
  `,
})
export class ChangeSelection {
  private readonly catalog = inject(CatalogService);
  protected readonly i18n = inject(I18nService);

  readonly item = input.required<BookingSelection>();
  /** The checkout holds the new seats on save; the cart only stores the change. */
  readonly holdOnSave = input(false);
  readonly labelKey = input('cart.changeDate');
  readonly variant = input<'ghost' | 'outline' | 'link'>('ghost');
  readonly size = input<'sm' | 'default'>('sm');
  readonly buttonClass = input('');
  readonly buttonId = input<string | null>(null);
  readonly changed = output<{ previous: string; next: BookingSelection }>();

  /** The sheet trigger sets its own id, so the one asked for goes through its input. */
  private readonly autoId = `change-selection-${++nextId}`;
  protected readonly triggerId = computed(() => this.buttonId() ?? this.autoId);
  protected readonly tour = computed(() => this.catalog.tourById(this.item().tourSlug) ?? null);
}
