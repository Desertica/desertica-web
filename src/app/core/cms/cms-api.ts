import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { LOCALES, type AppLocale } from '../i18n/catalogs';
import { CMS_CONFIG } from './cms-config';
import {
  mapCms,
  type CmsRaw,
  type MapOptions,
  type RawByLocale,
  type RawEntry,
  type RawSingleByLocale,
} from './cms-mapper';
import type { CmsSnapshot } from './cms-models';

const PAGE_SIZE = 100;

/**
 * `populate=*` stops at the first level, so media nested in components needs explicit paths.
 * Keys use Strapi's bracket syntax and are sent as-is.
 */
const POPULATE: Readonly<Record<string, Record<string, string>>> = {
  destinations: { 'populate[image]': 'true' },
  tours: {
    'populate[destination][fields][0]': 'slug',
    'populate[image]': 'true',
    'populate[gallery]': 'true',
    'populate[itineraryFile]': 'true',
    'populate[practices]': 'true',
    'populate[paragraphs]': 'true',
    'populate[expandedParagraphs]': 'true',
    'populate[included]': 'true',
    'populate[excluded]': 'true',
    'populate[pack]': 'true',
    'populate[notes]': 'true',
    'populate[faqs]': 'true',
    'populate[assurances]': 'true',
    'populate[itinerary][populate][0]': 'image',
    'populate[videos][populate][0]': 'poster',
    'populate[videos][populate][1]': 'webm',
    'populate[videos][populate][2]': 'mp4',
  },
  'media-slots': {
    'populate[image]': 'true',
    'populate[video]': 'true',
    'populate[poster]': 'true',
  },
  pages: { 'populate[heroImage]': 'true' },
  'blog-posts': {
    'populate[cover]': 'true',
    'populate[section][fields][0]': 'slug',
    'populate[author][populate][0]': 'photo',
    'populate[tours][fields][0]': 'slug',
    'populate[practical]': 'true',
  },
  products: { 'populate[image]': 'true', 'populate[gallery]': 'true' },
  'site-setting': { 'populate[shareImage]': 'true', 'populate[placeholderImage]': 'true' },
  'theme-setting': { 'populate[light]': 'true', 'populate[dark]': 'true' },
  'booking-setting': { 'populate[assurances]': 'true' },
  navigation: {
    'populate[headerLinks]': 'true',
    'populate[footerBrandLinks]': 'true',
    'populate[footerLegalLinks]': 'true',
  },
};
const MAX_PAGES = 20;

type Cached = { key: string; at: number; snapshot: CmsSnapshot };

let cached: Cached | null = null;
let inflight: { key: string; promise: Promise<CmsSnapshot | null> } | null = null;
let retryAfter = 0;
/** Pause before asking a failing Strapi again when there is no snapshot to fall back on. */
const RETRY_MS = 5_000;

/** Drops the shared server-side cache (tests). */
export function resetCmsCache(): void {
  cached = null;
  inflight = null;
  retryAfter = 0;
}

/**
 * Reads published content from Strapi. Runs on the server only (SSR and prerender); the browser
 * receives the mapped snapshot through TransferState. Results are cached across requests for
 * `cacheTtlMs`, and the last good snapshot is served if Strapi becomes unreachable.
 */
@Injectable({ providedIn: 'root' })
export class CmsApi {
  private readonly http = inject(HttpClient);
  private readonly config = inject(CMS_CONFIG);

  get enabled(): boolean {
    return !!this.config.url;
  }

  get publicUrl(): string | null {
    return this.config.publicUrl ?? this.config.url;
  }

  /**
   * A stale snapshot is returned at once while a refresh runs in the background, so a slow or dead
   * Strapi never makes visitors wait for the timeout. A failed refresh pushes the next try back by
   * a few seconds instead of retrying on every request.
   */
  async load(options: MapOptions): Promise<CmsSnapshot | null> {
    const base = this.config.url;
    if (!base) {
      return null;
    }

    const now = Date.now();
    const hit = cached?.key === base ? cached : null;
    if (hit && now - hit.at < this.config.cacheTtlMs) {
      return hit.snapshot;
    }

    if (inflight?.key !== base) {
      if (!hit && now < retryAfter) {
        return null;
      }

      const failed = () => {
        retryAfter = Date.now() + Math.min(this.config.cacheTtlMs, RETRY_MS);
        if (cached?.key === base) {
          cached.at = Date.now();
        }

        return null;
      };
      const promise = this.fetchSnapshot(base, options)
        .then((snapshot) => {
          if (!snapshot) {
            return failed();
          }

          cached = { key: base, at: Date.now(), snapshot };
          return snapshot;
        })
        .catch(failed)
        .finally(() => {
          inflight = null;
        });
      inflight = { key: base, promise };
    }

    return hit?.snapshot ?? inflight!.promise;
  }

  /**
   * Draft preview: content collections come with `status=draft`. Never reads or writes the shared cache, so a draft
   * cannot reach a visitor; a failure answers `null` instead of falling back to anything.
   */
  loadDraft(options: MapOptions): Promise<CmsSnapshot | null> {
    const base = this.config.url;
    return base ? this.fetchSnapshot(base, options, true).catch(() => null) : Promise.resolve(null);
  }

  private async fetchSnapshot(
    base: string,
    options: MapOptions,
    draft = false,
  ): Promise<CmsSnapshot | null> {
    const status: Record<string, string> = draft ? { status: 'draft' } : {};
    const [
      destinations,
      tours,
      translations,
      mediaSlots,
      pages,
      posts,
      blogSections,
      products,
      site,
      theme,
      forms,
      booking,
      navigation,
    ] = await Promise.all([
      this.collection(base, 'destinations', { sort: 'order:asc', ...status }),
      this.collection(base, 'tours', { sort: 'order:asc', ...status }),
      this.collection(base, 'translations', { sort: 'key:asc' }),
      this.collection(base, 'media-slots'),
      this.collection(base, 'pages', status),
      this.collection(base, 'blog-posts', { sort: 'publishedDate:desc', ...status }),
      this.collection(base, 'blog-categories', { sort: 'order:asc' }),
      this.collection(base, 'products', { sort: 'order:asc', ...status }),
      this.single(base, 'site-setting'),
      this.single(base, 'theme-setting'),
      this.single(base, 'form-setting'),
      this.singleByLocale(base, 'booking-setting'),
      this.singleByLocale(base, 'navigation'),
    ]);

    const raw: CmsRaw = {
      destinations,
      tours,
      translations,
      mediaSlots,
      pages,
      posts,
      blogSections,
      products,
      site,
      theme,
      forms,
      booking,
      navigation,
    };
    // Tours and destinations are the catalog: without them a snapshot would replace good data with the static fallback.
    if (!raw.tours || !raw.destinations) {
      return null;
    }

    // Any other resource that failed would blank its part of the site (copy, navigation, media), so with a good snapshot at hand the whole refresh counts as failed.
    if (!draft && cached?.key === base && Object.values(raw).some((value) => value === undefined)) {
      return null;
    }

    return mapCms(raw, options);
  }

  private async collection(
    base: string,
    path: string,
    extra: Record<string, string> = {},
  ): Promise<RawByLocale | undefined> {
    try {
      const entries = await Promise.all(
        LOCALES.map(
          async (locale) => [locale, await this.pages(base, path, locale, extra)] as const,
        ),
      );
      return Object.fromEntries(entries) as unknown as RawByLocale;
    } catch {
      return undefined;
    }
  }

  private async pages(
    base: string,
    path: string,
    locale: AppLocale,
    extra: Record<string, string>,
  ): Promise<RawEntry[]> {
    const result: RawEntry[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const body = await this.get<{
        data?: RawEntry[];
        meta?: { pagination?: { pageCount?: number } };
      }>(base, path, {
        ...extra,
        ...POPULATE[path],
        locale,
        'pagination[page]': String(page),
        'pagination[pageSize]': String(PAGE_SIZE),
      });
      result.push(...(body.data ?? []));
      if (page >= (body.meta?.pagination?.pageCount ?? 1)) {
        break;
      }
    }

    return result;
  }

  private async single(
    base: string,
    path: string,
    locale?: AppLocale,
  ): Promise<RawEntry | null | undefined> {
    try {
      const body = await this.get<{ data?: RawEntry | null }>(base, path, {
        ...POPULATE[path],
        ...(locale ? { locale } : {}),
      });
      return body.data ?? null;
    } catch (error) {
      // Strapi answers 404 for a single type that has no published entry: that is "no content", not a failure.
      return error instanceof HttpErrorResponse && error.status === 404 ? null : undefined;
    }
  }

  /** A localized single type: one entry per language, or `undefined` when the CMS lacks it. */
  private async singleByLocale(base: string, path: string): Promise<RawSingleByLocale | undefined> {
    const entries = await Promise.all(LOCALES.map((locale) => this.single(base, path, locale)));
    if (entries.includes(undefined)) {
      return undefined;
    }

    return Object.fromEntries(
      LOCALES.map((locale, index) => [locale, entries[index]]),
    ) as unknown as RawSingleByLocale;
  }

  private get<T>(base: string, path: string, query: Record<string, string>): Promise<T> {
    const headers = this.config.token
      ? { Authorization: `Bearer ${this.config.token}` }
      : undefined;
    return firstValueFrom(
      this.http
        // The browser gets the mapped snapshot in TransferState; copying the raw Strapi responses too added ~250 kB to every page.
        .get<T>(`${base}/api/${path}`, {
          params: new HttpParams({ fromObject: query }),
          headers,
          transferCache: false,
        })
        .pipe(timeout({ first: this.config.timeoutMs })),
    );
  }
}
