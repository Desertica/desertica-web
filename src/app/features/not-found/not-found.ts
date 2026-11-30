import { ChangeDetectionStrategy, Component, RESPONSE_INIT, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { I18nService } from '../../core/i18n/i18n';
import { StatusPage } from '../../core/layout/status-page';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { usePageMeta } from '../../core/seo/page-meta';

/** Unknown URLs answer a real 404 (not a redirect to the home page, which search engines read as a soft 404). */
@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, HlmButton, StatusPage],
  template: `
    <app-status-page icon="lucideCompass" labelKey="notFound.label" titleKey="notFound.heading" bodyKey="notFound.body">
      <a hlmBtn routerLink="/tours">{{ 'notFound.tours' | translate: i18n.locale() }}</a>
      <a hlmBtn variant="outline" routerLink="/">{{
        'notFound.home' | translate: i18n.locale()
      }}</a>
    </app-status-page>
  `,
})
export class NotFound {
  protected readonly i18n = inject(I18nService);

  constructor() {
    const response = inject(RESPONSE_INIT, { optional: true });
    if (response) {
      response.status = 404;
    }

    usePageMeta(() => ({ title: this.i18n.t('notFound.title'), noindex: true, breadcrumbs: [] }));
  }
}
