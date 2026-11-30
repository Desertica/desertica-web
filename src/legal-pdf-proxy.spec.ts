import express from 'express';
import { legalPdfProxy } from './legal-pdf-proxy';
import { type Started, startApp } from './testing-http';

describe('legalPdfProxy', () => {
  const open: Started[] = [];
  afterEach(() => open.splice(0).forEach((started) => started.close()));

  const setup = async () => {
    const calls: string[] = [];
    const api = express();
    api.get('/api/public/legal-documents/:kind', (req, res) => {
      calls.push(req.originalUrl);
      if (req.params.kind === 'COOKIES') {
        res.status(404).json({ message: 'Legal document not found' });
        return;
      }
      res.json({ kind: req.params.kind, text: 'Texto' });
    });
    api.get('/api/public/legal-documents/:kind/pdf', (req, res) => {
      calls.push(req.originalUrl);
      if (req.params.kind === 'COOKIES') {
        res.status(404).json({ message: 'Legal document not found' });
        return;
      }
      res.set({
        'Content-Disposition': 'inline; filename="desertica-privacy-es.pdf"',
        ETag: '"abc"',
      });
      res.type('application/pdf').send(Buffer.from('%PDF-1.5 bytes ÿ'));
    });
    const upstream = await startApp(api);
    const web = express();
    web.use('/api/legal-pdf', legalPdfProxy({ apiUrl: upstream.url }));
    const app = await startApp(web);
    open.push(upstream, app);
    return { get: (path: string) => fetch(`${app.url}/api/legal-pdf/${path}`), calls };
  };

  it('passes the PDF through byte for byte and lets only this site frame it', async () => {
    const { get, calls } = await setup();
    const res = await get('PRIVACY?locale=es');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe(
      'inline; filename="desertica-privacy-es.pdf"',
    );
    expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'self'");
    expect(res.headers.get('etag')).toBe('"abc"');
    expect(Buffer.from(await res.arrayBuffer()).equals(Buffer.from('%PDF-1.5 bytes ÿ'))).toBe(true);
    expect(calls).toEqual(['/api/public/legal-documents/PRIVACY/pdf?locale=es']);
  });

  it('answers 404 for unpublished documents and refuses other kinds or languages without calling the API', async () => {
    const { get, calls } = await setup();

    expect((await get('COOKIES?locale=en')).status).toBe(404);
    expect((await get('WAIVER?locale=es')).status).toBe(404);
    expect((await get('TERMS?locale=fr')).status).toBe(404);
    expect((await get('TERMS?locale=es%26x=1')).status).toBe(404);
    expect(calls).toHaveLength(1);
  });

  it('passes the published text through for pages reached by a link click', async () => {
    const { get, calls } = await setup();
    const res = await get('PRIVACY/text?locale=es');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ kind: 'PRIVACY', text: 'Texto' });
    expect((await get('COOKIES/text?locale=es')).status).toBe(404);
    expect((await get('WAIVER/text?locale=es')).status).toBe(404);
    expect(calls).toEqual([
      '/api/public/legal-documents/PRIVACY?locale=es',
      '/api/public/legal-documents/COOKIES?locale=es',
    ]);
  });
});
