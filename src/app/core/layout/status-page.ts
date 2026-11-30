import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCompass, lucideHourglass } from '@ng-icons/lucide';
import { I18nService } from '../i18n/i18n';
import { TranslatePipe } from '../i18n/translate-pipe';

/**
 * Full-page state shared by "not found" and "coming soon": an icon in a soft circle, a short label,
 * the heading and one line, then the ways out (projected buttons). The server's 500 page
 * (`src/error-page.ts`) copies this layout in plain HTML.
 */
@Component({
  selector: 'app-status-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgIcon],
  providers: [provideIcons({ lucideCompass, lucideHourglass })],
  host: { class: 'block' },
  template: `
    <section
      class="mx-auto flex min-h-[60svh] max-w-xl flex-col items-center justify-center px-4 py-20 text-center sm:px-6"
    >
      <span class="bg-muted flex size-20 items-center justify-center rounded-full">
        <ng-icon [name]="icon()" size="2.5rem" strokeWidth="1.5" aria-hidden="true" />
      </span>
      <p class="eyebrow mt-8">{{ labelKey() | translate: i18n.locale() }}</p>
      <h1 class="font-heading mt-3 text-4xl text-balance sm:text-5xl">
        {{ titleKey() | translate: i18n.locale() }}
      </h1>
      <p class="text-muted-foreground mt-4 text-lg text-balance">
        {{ bodyKey() | translate: i18n.locale() }}
      </p>
      <div class="mt-8 flex flex-wrap justify-center gap-3">
        <ng-content />
      </div>
    </section>
  `,
})
export class StatusPage {
  /** Compass for "not found", hourglass for "coming soon". */
  readonly icon = input.required<'lucideCompass' | 'lucideHourglass'>();
  readonly labelKey = input.required<string>();
  readonly titleKey = input.required<string>();
  readonly bodyKey = input.required<string>();

  protected readonly i18n = inject(I18nService);
}
