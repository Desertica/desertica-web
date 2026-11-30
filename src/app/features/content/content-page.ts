import { NgOptimizedImage, isPlatformServer } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  PendingTasks,
  TransferState,
  computed,
  inject,
  makeStateKey,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { API_URL } from '../../core/api/api-client';
import { BookingApi, type LegalDocumentWithText } from '../../core/api/booking-api';
import { CatalogService } from '../../core/catalog/catalog';
import { tourPath } from '../../core/catalog/tours';
import { ContentBody } from '../../core/cms/content-body';
import { I18nService } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { TourCard } from '../../core/layout/tour-card';
import { usePageMeta } from '../../core/seo/page-meta';
import { LegalDocument } from './legal-document';

type ContentRouteData = {
  /** CMS `page` slug (also used by destination hubs). */
  slug?: string;
  titleKey?: string;
  leadKey?: string;
  /** Destination slug: renders that destination's tours under the copy. */
  destination?: string;
};

/** Legal pages whose text is the version published in the backoffice (what the customer accepts). */
const LEGAL_KINDS = {
  terms: 'TERMS',
  privacy: 'PRIVACY',
  cancellation: 'CANCELLATION',
  cookies: 'COOKIES',
  conduct: 'CONDUCT',
} as const;

/**
 * Generic page for terms, privacy, hubs and any other route backed by a Strapi `page` entry.
 * Falls back to the i18n title/lead keys when the CMS has nothing for the slug.
 */
@Component({
  selector: 'app-content-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, RouterLink, TranslatePipe, ContentBody, TourCard, LegalDocument],
  template: `
    @if (hero(); as src) {
      <div class="relative h-[min(36svh,22rem)] w-full overflow-hidden">
        <img [ngSrc]="src" fill priority sizes="100vw" alt="" class="rounded-none object-cover" />
      </div>
    }
    @if (legalKind) {
      <section class="px-4 py-12 sm:px-6">
        @if (legalLoaded()) {
          <app-legal-document
            [doc]="legal()"
            [title]="title()"
            [kind]="legalKind"
            [pdf]="legalPdf()"
          />
        }
      </section>
    } @else {
      <section class="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h1 class="font-heading text-4xl">{{ title() }}</h1>
        @if (lead()) {
          <p class="text-muted-foreground mt-4 max-w-2xl">{{ lead() }}</p>
        }
        <app-content-body class="mt-8" [markdown]="body()" />

        @if (tours().length) {
          <div class="mt-12 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            @for (tour of tours(); track tour.id) {
              <a class="block" [routerLink]="detailPath(tour.id)">
                <app-tour-card [tour]="tour" />
              </a>
            }
          </div>
          <p class="mt-8">
            <a class="underline underline-offset-4" routerLink="/tours">{{
              'nav.toursAll' | translate: i18n.locale()
            }}</a>
          </p>
        }
      </section>
    }
  `,
})
export class ContentPage {
  private readonly catalog = inject(CatalogService);
  private readonly data = toSignal(inject(ActivatedRoute).data, {
    initialValue: {} as ContentRouteData,
  });

  protected readonly i18n = inject(I18nService);
  protected readonly detailPath = tourPath;

  private readonly cms = computed(() => {
    const page = this.catalog.page(this.data().slug ?? '');
    return page ? this.catalog.localized(page.i18n, this.i18n.locale()) : undefined;
  });
  private readonly destination = computed(() => {
    const id = this.data().destination;
    return id ? this.catalog.destinationById(id) : undefined;
  });

  /** Backoffice kind of a legal page: its text is only ever the published version, never the CMS page. */
  protected readonly legalKind = LEGAL_KINDS[(this.data().slug ?? '') as keyof typeof LEGAL_KINDS];
  /** Version published in the backoffice; `null` until loaded, when none is published or the API failed. */
  protected readonly legal = signal<LegalDocumentWithText | null>(null);
  /** The API typeset that version as a PDF (LaTeX): the page shows it in the viewer, else only the text. */
  protected readonly legalPdf = signal(false);
  /** False only while the browser fetches a page reached by a link click, so "coming soon" never flashes. */
  protected readonly legalLoaded = signal(true);

  protected readonly title = computed(
    () => this.legal()?.title || this.cms()?.title || this.i18n.t(this.data().titleKey ?? ''),
  );
  protected readonly lead = computed(
    () => this.cms()?.lead || this.i18n.t(this.data().leadKey ?? ''),
  );
  protected readonly body = computed(() => this.cms()?.body ?? '');
  protected readonly hero = computed(
    () => this.catalog.page(this.data().slug ?? '')?.heroImage ?? this.destination()?.image,
  );
  protected readonly tours = computed(() => this.destination()?.tours ?? []);

  constructor() {
    this.loadLegal();
    usePageMeta(() => ({
      title: this.cms()?.seoTitle || this.title(),
      description: this.cms()?.seoDescription || this.lead(),
      image: this.hero(),
      breadcrumbs: [],
    }));
  }

  /**
   * Fetched on the server (the API URL never reaches the browser) and handed over in TransferState, so the
   * browser shows the same text without calling the API. Without an API or a published version the paper says
   * the document is coming and gives the site contact; the cause is logged on the server. A page reached by a link
   * click has no server copy, so the browser asks this site's legal proxy instead.
   */
  private loadLegal(): void {
    const kind = this.legalKind;
    if (!kind) {
      return;
    }

    const key = makeStateKey<{ doc: LegalDocumentWithText | null; pdf: boolean }>(
      `legal:${kind}:${this.i18n.locale()}`,
    );
    const state = inject(TransferState);
    if (!isPlatformServer(inject(PLATFORM_ID))) {
      const saved = state.get(key, null);
      if (saved) {
        this.legal.set(saved.doc);
        this.legalPdf.set(saved.pdf);
      } else {
        void this.fetchLegalInBrowser(kind, this.i18n.locale());
      }
      return;
    }

    if (!inject(API_URL)) {
      console.warn(`[legal] ${kind}: no API_URL, showing the coming-soon note`);
      return;
    }

    const api = inject(BookingApi);
    inject(PendingTasks).run(async () => {
      const result = await api.legalDocument(kind, this.i18n.locale());
      const doc = result.ok ? result.data : null;
      if (!result.ok) {
        // 404 is "nothing published in this language yet"; anything else is the API failing.
        const log = result.status === 404 ? console.warn : console.error;
        log(`[legal] ${kind} (${this.i18n.locale()}): ${result.status} ${result.message}`);
      }
      const pdf = !!doc && (await api.legalDocumentPdf(kind, this.i18n.locale()));
      if (doc && !pdf) {
        console.error(`[legal] ${kind} (${this.i18n.locale()}): no PDF, showing the text only`);
      }
      state.set(key, { doc, pdf });
      this.legal.set(doc);
      this.legalPdf.set(pdf);
    });
  }

  private async fetchLegalInBrowser(kind: string, locale: string): Promise<void> {
    this.legalLoaded.set(false);
    const url = `/api/legal-pdf/${kind}`;
    const [text, pdf] = await Promise.all([
      fetch(`${url}/text?locale=${locale}`).catch(() => null),
      fetch(`${url}?locale=${locale}`, { method: 'HEAD' }).catch(() => null),
    ]);
    const doc = text?.ok
      ? ((await text.json().catch(() => null)) as LegalDocumentWithText | null)
      : null;
    this.legal.set(doc);
    this.legalPdf.set(!!doc && !!pdf?.ok && pdf.headers.get('content-type') === 'application/pdf');
    this.legalLoaded.set(true);
  }
}
