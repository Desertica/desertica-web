import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { HlmAccordionImports } from '@spartan-ng/helm/accordion';
import type { TourFaq } from '../../../core/catalog/tour-pages';
import { I18nService } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';

/**
 * Frequently asked questions of a tour. They are visible text, which is what lets the page also
 * publish them as `FAQPage` structured data. The Spartan accordion keeps every answer in the HTML
 * (closed ones only collapse), so they stay readable for search engines.
 */
@Component({
  selector: 'app-tour-faqs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmAccordionImports, TranslatePipe],
  template: `
    <section class="mx-auto max-w-3xl px-4 pb-12 sm:px-6" aria-labelledby="tour-faqs-title">
      <h2 id="tour-faqs-title" class="font-heading text-2xl">{{ 'tour.faqs' | translate: i18n.locale() }}</h2>
      <hlm-accordion class="mt-4" type="multiple">
        @for (faq of faqs(); track faq.questionKey) {
          <hlm-accordion-item>
            <hlm-accordion-trigger class="text-base">{{ faq.questionKey | translate: i18n.locale() }}</hlm-accordion-trigger>
            <hlm-accordion-content>
              <p class="text-muted-foreground text-base whitespace-pre-line">{{ faq.answerKey | translate: i18n.locale() }}</p>
            </hlm-accordion-content>
          </hlm-accordion-item>
        }
      </hlm-accordion>
    </section>
  `,
})
export class TourFaqs {
  readonly faqs = input.required<readonly TourFaq[]>();
  protected readonly i18n = inject(I18nService);
}
