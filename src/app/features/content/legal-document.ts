import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDownload, lucideExternalLink, lucidePrinter } from '@ng-icons/lucide';
import { DomSanitizer } from '@angular/platform-browser';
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
 * A legal document in a paper box: the PDF the API typesets with LaTeX in the browser's viewer (scroll, zoom,
 * download, print) with its text under "Ver en texto" for screen readers, search engines and phones; the text alone
 * when there is no PDF; and a "coming soon" note with the site contact when no version is published or the API failed.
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
  providers: [provideIcons({ lucideDownload, lucideExternalLink, lucidePrinter })],
  template: `
    <article
      class="legal-paper bg-card text-card-foreground border-border mx-auto border shadow-sm"
      [class]="
        pdf() && doc()
          ? 'max-w-3xl px-4 py-8 sm:px-8 sm:py-10'
          : 'max-w-2xl px-6 py-10 sm:px-14 sm:py-16'
      "
      [attr.lang]="locale()"
      id="legal-paper"
    >
      @if (doc() && !pdf()) {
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

      @if (doc() && pdf()) {
        <div class="legal-actions mt-6 flex flex-wrap justify-center gap-2">
          <a
            hlmBtn
            variant="outline"
            size="sm"
            [href]="pdfUrl()"
            target="_blank"
            rel="noopener"
            id="legal-open-pdf"
          >
            <ng-icon name="lucideExternalLink" aria-hidden="true" />
            {{ 'legal.openPdf' | translate: i18n.locale() }}
          </a>
          <a hlmBtn variant="ghost" size="sm" [href]="pdfUrl()" download id="legal-pdf">
            <ng-icon name="lucideDownload" aria-hidden="true" />
            {{ 'legal.downloadPdf' | translate: i18n.locale() }}
          </a>
        </div>
        <!-- Both closed: the page opens on the title and the buttons, and the PDF loads only when shown. -->
        <hlm-accordion class="legal-text-version mt-6" type="multiple">
          <!-- Phones skip the viewer: their browsers do not show a PDF inside a page reliably. -->
          <hlm-accordion-item class="hidden sm:block" (openedChange)="$event && pdfShown.set(true)">
            <hlm-accordion-trigger>{{
              'legal.viewPdf' | translate: i18n.locale()
            }}</hlm-accordion-trigger>
            <hlm-accordion-content>
              @if (pdfShown()) {
                <iframe
                  class="legal-viewer border-border mb-4 h-[85svh] w-full border"
                  [src]="viewerUrl()"
                  [title]="title()"
                  loading="lazy"
                  id="legal-viewer"
                ></iframe>
              }
            </hlm-accordion-content>
          </hlm-accordion-item>
          <hlm-accordion-item>
            <hlm-accordion-trigger>{{
              'legal.textVersion' | translate: i18n.locale()
            }}</hlm-accordion-trigger>
            <hlm-accordion-content>
              <div class="mx-auto max-w-2xl pb-6 sm:px-6">
                <ng-container [ngTemplateOutlet]="text" />
              </div>
            </hlm-accordion-content>
          </hlm-accordion-item>
        </hlm-accordion>
      } @else if (doc()) {
        <ng-container [ngTemplateOutlet]="text" />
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

    <ng-template #text>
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
    </ng-template>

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
  /** Backoffice kind, for the PDF address. */
  readonly kind = input<string>('');
  /** The API typeset this version as a PDF: show it in the viewer. */
  readonly pdf = input(false);
  /** The viewer is created on first open: a hidden iframe would still fetch and render the PDF on page load. */
  protected readonly pdfShown = signal(false);

  private readonly catalog = inject(CatalogService);
  protected readonly i18n = inject(I18nService);
  protected readonly glyph = whatsappGlyph;
  protected readonly contact = this.catalog.contact;
  protected readonly company = this.catalog.legal;

  protected readonly locale = computed(() => this.doc()?.locale ?? this.i18n.locale());
  /** Same-origin route (`src/legal-pdf-proxy.ts`); the API URL never reaches the browser. */
  protected readonly pdfUrl = computed(
    () => `/api/legal-pdf/${this.kind()}?locale=${this.locale()}`,
  );
  private readonly sanitizer = inject(DomSanitizer);
  // Built from a fixed path, the backoffice kind and the page language only, so it is safe to trust.
  protected readonly viewerUrl = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(`${this.pdfUrl()}#view=FitH`),
  );
  protected readonly outline = computed(() => legalOutline(this.doc()?.text ?? ''));
  private readonly ask = computed(() => this.i18n.t('legal.askEmail').split('{email}'));
  protected readonly askBefore = computed(() => this.ask()[0] ?? '');
  protected readonly askAfter = computed(() => this.ask()[1] ?? '');

  protected versionLabel(doc: LegalDocumentWithText): string {
    const date = new Intl.DateTimeFormat(this.i18n.locale(), {
      dateStyle: 'long',
      timeZone: 'America/Lima',
    }).format(new Date(doc.publishedAt));
    return this.i18n.t('pages.legalVersion').replace('{date}', date);
  }

  /** "Download PDF" is the same dialog: the browser saves the print sheet (only the paper) as PDF. */
  protected print(): void {
    window.print();
  }
}
