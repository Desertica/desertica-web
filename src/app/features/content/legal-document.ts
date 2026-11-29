import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDownload, lucidePrinter } from '@ng-icons/lucide';
import { HlmAccordionImports } from '@spartan-ng/helm/accordion';
import { HlmButton } from '@spartan-ng/helm/button';
import type { LegalDocumentWithText } from '../../core/api/booking-api';
import { CatalogService } from '../../core/catalog/catalog';
import { ContentBody } from '../../core/cms/content-body';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { whatsappGlyph } from '../../core/layout/footer-social-icons';
import { legalOutline } from './legal-outline';

/**
 * A legal document laid out as a formal paper (title block, index, numbered sections, Latin Modern), and the
 * same paper with a "coming soon" note and the site contact when no version is published or the API failed.
 */
@Component({
  selector: 'app-legal-document',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrl: './legal-document.css',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    NgIcon,
    HlmButton,
    HlmAccordionImports,
    TranslatePipe,
    ContentBody,
  ],
  providers: [provideIcons({ lucideDownload, lucidePrinter })],
  template: `
    <article
      class="legal-paper bg-card text-card-foreground border-border mx-auto max-w-2xl border px-6 py-10 shadow-sm sm:px-14 sm:py-16"
      [attr.lang]="locale()"
      id="legal-paper"
    >
      @if (doc()) {
        <div class="legal-actions mb-8 flex justify-end gap-2">
          <button hlmBtn variant="ghost" size="sm" type="button" (click)="print()" id="legal-pdf">
            <ng-icon name="lucideDownload" aria-hidden="true" />
            {{ 'legal.downloadPdf' | translate: i18n.locale() }}
          </button>
          <button hlmBtn variant="ghost" size="sm" type="button" (click)="print()" id="legal-print">
            <ng-icon name="lucidePrinter" aria-hidden="true" />
            {{ 'legal.print' | translate: i18n.locale() }}
          </button>
        </div>
      }

      <header class="font-document text-center">
        <h1 class="text-3xl text-balance">{{ title() }}</h1>
        @if (doc(); as d) {
          <p class="text-muted-foreground mt-4 text-sm" id="legal-version">{{ versionLabel(d) }}</p>
          @if (company().ruc) {
            <p class="text-muted-foreground mt-1 text-sm" id="legal-company">
              {{ company().name }} · {{ 'footer.ruc' | translate: i18n.locale() }}
              {{ company().ruc }}
            </p>
          }
        }
      </header>

      @if (doc()) {
        @if (outline().sections.length) {
          <nav
            class="legal-toc font-document mt-10"
            [attr.aria-label]="'legal.contents' | translate: i18n.locale()"
          >
            <div class="hidden sm:block">
              <h2 class="text-lg">
                {{ 'legal.contents' | translate: i18n.locale() }}
              </h2>
              <ng-container [ngTemplateOutlet]="toc" />
            </div>
            <hlm-accordion class="sm:hidden" type="single">
              <hlm-accordion-item>
                <hlm-accordion-trigger>{{
                  'legal.contents' | translate: i18n.locale()
                }}</hlm-accordion-trigger>
                <hlm-accordion-content
                  ><ng-container [ngTemplateOutlet]="toc"
                /></hlm-accordion-content>
              </hlm-accordion-item>
            </hlm-accordion>
          </nav>
        }

        <div class="font-document legal-text mt-10">
          <app-content-body [markdown]="outline().preamble" />
          @for (section of outline().sections; track section.id) {
            <section [attr.aria-labelledby]="section.id">
              <h2 class="text-xl" [id]="section.id">{{ section.title }}</h2>
              <app-content-body [markdown]="section.body" />
            </section>
          }
        </div>
      } @else {
        <div class="font-document legal-text mt-10" id="legal-soon">
          <p>{{ 'legal.soon' | translate: i18n.locale() }}</p>
          @if (contact().mailto; as mailto) {
            <p class="mt-4">
              {{ askBefore()
              }}<a class="underline underline-offset-4" [href]="mailto">{{ contact().email }}</a
              >{{ askAfter() }}
            </p>
          }
          @if (contact().whatsapp; as href) {
            <p class="mt-6">
              <a
                hlmBtn
                variant="outline"
                class="font-sans"
                [href]="href"
                target="_blank"
                rel="noopener noreferrer"
                id="legal-whatsapp"
              >
                <ng-icon [svg]="glyph" aria-hidden="true" />
                {{ 'legal.whatsapp' | translate: i18n.locale() }}
              </a>
            </p>
          }
        </div>
      }
    </article>

    <ng-template #toc>
      <ol class="mt-3 flex flex-col gap-1 text-sm">
        @for (section of outline().sections; track section.id) {
          <li>
            <a
              class="text-muted-foreground hover:text-foreground focus-visible:underline"
              [routerLink]="[]"
              [fragment]="section.id"
              >{{ section.title }}</a
            >
          </li>
        }
      </ol>
    </ng-template>
  `,
})
export class LegalDocument {
  /** The version in force; `null` when none is published or the API could not be read. */
  readonly doc = input<LegalDocumentWithText | null>(null);
  readonly title = input.required<string>();

  private readonly catalog = inject(CatalogService);
  protected readonly i18n = inject(I18nService);
  protected readonly glyph = whatsappGlyph;
  protected readonly contact = this.catalog.contact;
  protected readonly company = this.catalog.legal;

  protected readonly locale = computed(() => this.doc()?.locale ?? this.i18n.locale());
  protected readonly outline = computed(() => legalOutline(this.doc()?.text ?? ''));
  private readonly ask = computed(() => this.i18n.t('legal.askEmail').split('{email}'));
  protected readonly askBefore = computed(() => this.ask()[0] ?? '');
  protected readonly askAfter = computed(() => this.ask()[1] ?? '');

  protected versionLabel(doc: LegalDocumentWithText): string {
    const date = new Intl.DateTimeFormat(this.i18n.locale(), {
      dateStyle: 'long',
      timeZone: 'America/Lima',
    }).format(new Date(doc.publishedAt));
    return this.i18n
      .t('pages.legalVersion')
      .replace('{version}', String(doc.version))
      .replace('{date}', date);
  }

  /** "Download PDF" is the same dialog: the browser saves the print sheet (only the paper) as PDF. */
  protected print(): void {
    window.print();
  }
}
