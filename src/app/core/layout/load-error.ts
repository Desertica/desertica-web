import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { CatalogService } from '../catalog/catalog';
import { I18nService } from '../i18n/i18n';
import { TranslatePipe } from '../i18n/translate-pipe';

/**
 * Notice for a part of a page that failed to load (availability, a booking, a form): what failed,
 * a retry when the part can try again, and WhatsApp so the visitor is never stuck. The rest of the
 * page stays as it is.
 */
@Component({
  selector: 'app-load-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, HlmButton, NgIcon],
  providers: [provideIcons({ lucideTriangleAlert })],
  host: { class: 'block' },
  template: `
    <div role="alert" class="border-destructive/50 rounded-2xl border p-4">
      <p class="text-destructive flex items-start gap-2 text-sm">
        <ng-icon name="lucideTriangleAlert" class="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{{ messageKey() | translate: i18n.locale() }}</span>
      </p>
      @if (canRetry() || whatsapp()) {
        <div class="mt-3 flex flex-wrap gap-2">
          @if (canRetry()) {
            <button hlmBtn type="button" variant="outline" size="sm" (click)="retry.emit()">
              {{ 'status.retry' | translate: i18n.locale() }}
            </button>
          }
          @if (whatsapp(); as href) {
            <a hlmBtn variant="outline" size="sm" [href]="href" target="_blank" rel="noopener">
              {{ 'status.whatsapp' | translate: i18n.locale() }}
            </a>
          }
        </div>
      }
    </div>
  `,
})
export class LoadError {
  readonly messageKey = input.required<string>();
  /** Shows "Try again"; the parent reloads the part on `retry`. */
  readonly canRetry = input(false);
  readonly retry = output<void>();

  protected readonly i18n = inject(I18nService);
  private readonly catalog = inject(CatalogService);
  /** Null while the number is still a placeholder (`XXXX`). */
  protected readonly whatsapp = computed(() => this.catalog.contact().whatsapp);
}
