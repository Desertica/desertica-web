import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { API_URL } from '../../core/api/api-client';
import { mockApi } from '../../testing/mock-api';
import { settle } from '../../testing/settle';
import { ContentPage } from './content-page';

const DOC = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'TERMS',
  locale: 'en',
  version: 3,
  cmsSlug: 'terms',
  tourRefId: null,
  title: 'Terms published in the backoffice',
  text: 'The text the customer accepts.\n\n## Who we are\nUs.\n\n## Prices\nSoles.',
  publishedAt: '2026-11-10T15:00:00.000Z',
  contentHash: 'h',
};

describe('ContentPage legal documents', () => {
  let mock: ReturnType<typeof mockApi> | undefined;
  afterEach(() => mock?.restore());

  const setup = (platform: 'server' | 'browser', slug = 'terms') =>
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: API_URL, useValue: 'http://api.test' },
        { provide: ActivatedRoute, useValue: { data: of({ slug, titleKey: 'footer.terms' }) } },
      ],
    });

  it('shows on the server the version published in the backoffice and hands it to the browser', async () => {
    mock = mockApi({ 'GET /public/legal-documents/TERMS': () => ({ body: DOC }) });
    setup('server');
    const fixture = TestBed.createComponent(ContentPage);
    await settle(fixture);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Terms published in the backoffice');
    expect(el.textContent).toContain('The text the customer accepts.');
    expect(el.querySelector('#legal-version')?.textContent?.trim()).toBe(
      'In force since November 10, 2026',
    );
    const toc = [...el.querySelectorAll('.legal-toc .hidden a')].map((a) => a.getAttribute('href'));
    expect(toc.map((href) => href?.split('#')[1])).toEqual(['sec-1', 'sec-2']);
    expect(el.querySelector('#sec-2')?.textContent).toBe('2. Prices');
    expect(
      TestBed.inject(TransferState).get(
        makeStateKey<{ doc: typeof DOC; pdf: boolean }>('legal:TERMS:en'),
        null,
      ),
    ).toEqual({ doc: DOC, pdf: false });
    // Without a PDF the paper shows the text and no viewer.
    expect(el.querySelector('#legal-viewer')).toBeNull();
  });

  it('shows the coming-soon paper and logs it when no version is published', async () => {
    mock = mockApi({});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    setup('server');
    const fixture = TestBed.createComponent(ContentPage);
    await settle(fixture);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#legal-version')).toBeNull();
    expect(el.querySelector('#legal-paper h1')?.textContent).toBeTruthy();
    expect(el.querySelector('#legal-soon')?.textContent).toContain('available soon');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[legal] TERMS'));
    warn.mockRestore();
  });

  it('reads the server copy in the browser instead of calling the API', async () => {
    mock = mockApi({});
    setup('browser');
    TestBed.inject(TransferState).set(
      makeStateKey<{ doc: typeof DOC; pdf: boolean }>('legal:TERMS:en'),
      { doc: DOC, pdf: true },
    );
    const fixture = TestBed.createComponent(ContentPage);
    await settle(fixture);

    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
      'Terms published',
    );
    expect(mock.calls).toHaveLength(0);
    expect((fixture.nativeElement as HTMLElement).querySelector('#legal-open-pdf')).not.toBeNull();
  });

  it('asks the legal proxy in the browser when the page was reached by a link click', async () => {
    mock = mockApi({});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === '/api/legal-pdf/TERMS/text?locale=en') {
        return new Response(JSON.stringify(DOC), {
          headers: { 'content-type': 'application/json' },
        });
      }
      expect([url, init?.method]).toEqual(['/api/legal-pdf/TERMS?locale=en', 'HEAD']);
      return new Response(null, { headers: { 'content-type': 'application/pdf' } });
    });
    setup('browser');
    const fixture = TestBed.createComponent(ContentPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#legal-soon')).toBeNull();
    await settle(fixture);
    await new Promise((resolve) => setTimeout(resolve));
    await settle(fixture);

    expect(el.querySelector('h1')?.textContent).toContain('Terms published');
    expect(el.querySelector('#legal-open-pdf')).not.toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    fetchSpy.mockRestore();
  });

  it('shows the LaTeX PDF in the viewer with its text under "View as text" when the API can typeset it', async () => {
    mock = mockApi({
      'GET /public/legal-documents/TERMS': () => ({ body: DOC }),
      'GET /public/legal-documents/TERMS/pdf': () => ({
        body: '%PDF',
        headers: { 'content-type': 'application/pdf' },
      }),
    });
    setup('server');
    const fixture = TestBed.createComponent(ContentPage);
    await settle(fixture);

    const el = fixture.nativeElement as HTMLElement;
    // The viewer is not created (nor the PDF fetched) until "View PDF" is opened.
    expect(el.querySelector('#legal-viewer')).toBeNull();
    el.querySelector<HTMLButtonElement>('.legal-text-version button')?.click();
    await settle(fixture);
    expect(el.querySelector('#legal-viewer')?.getAttribute('src')).toBe(
      '/api/legal-pdf/TERMS?locale=en#view=FitH',
    );
    expect(el.querySelector('#legal-open-pdf')?.getAttribute('href')).toBe(
      '/api/legal-pdf/TERMS?locale=en',
    );
    expect(el.querySelector('#legal-pdf')?.hasAttribute('download')).toBe(true);
    expect(el.querySelector('.legal-text-version')?.textContent).toContain('View as text');
    // The text stays in the page for screen readers and search engines.
    expect(el.textContent).toContain('The text the customer accepts.');
    expect(el.textContent).not.toMatch(/version \d/i);
  });

  it('leaves pages that are not legal documents alone', async () => {
    mock = mockApi({});
    setup('server', 'huacachina');
    const fixture = TestBed.createComponent(ContentPage);
    await settle(fixture);

    // The catalog reads the booking system's public data on every server render; no legal document is asked for.
    expect(mock.calls.filter((call) => call.path.includes('legal-documents'))).toHaveLength(0);
  });
});
