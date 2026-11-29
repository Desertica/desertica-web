import express from 'express';
import { clientKey, createRateLimiter } from './rate-limit';

const KINDS = new Set(['TERMS', 'PRIVACY', 'CANCELLATION', 'COOKIES', 'CONDUCT']);
const LOCALES = new Set(['es', 'en']);

/**
 * `GET /api/legal-pdf/:kind?locale=` serves the legal document PDF that desertica-api typesets with LaTeX, so
 * the browser never learns the API URL. It is the only response this site lets itself frame (the legal pages
 * show it in a viewer); everything else keeps `frame-ancestors 'none'`.
 */
export function legalPdfProxy(options: {
  apiUrl: string | null;
  timeoutMs?: number;
}): express.Router {
  const router = express.Router();
  const allowed = createRateLimiter(120, 10 * 60 * 1000);

  router.get('/:kind', async (req, res) => {
    const kind = req.params['kind'] ?? '';
    const locale = typeof req.query['locale'] === 'string' ? req.query['locale'] : '';
    if (!options.apiUrl || !KINDS.has(kind) || !LOCALES.has(locale)) {
      res.status(404).set('Cache-Control', 'no-store').json({ error: 'not_found' });
      return;
    }
    if (!allowed(`pdf|${clientKey(req.ip)}`)) {
      res.status(429).set('Retry-After', '60').json({ error: 'rate_limited' });
      return;
    }

    try {
      const upstream = await fetch(
        `${options.apiUrl}/api/public/legal-documents/${kind}/pdf?locale=${locale}`,
        { signal: AbortSignal.timeout(options.timeoutMs ?? 30_000) },
      );
      if (!upstream.ok || upstream.headers.get('content-type') !== 'application/pdf') {
        res
          .status(upstream.status === 404 ? 404 : 502)
          .set('Cache-Control', 'no-store')
          .json({ error: 'unavailable' });
        return;
      }

      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': upstream.headers.get('content-disposition') ?? 'inline',
        'Cache-Control': 'public, max-age=300',
        'Content-Security-Policy': "frame-ancestors 'self'",
        'X-Robots-Tag': 'noindex',
      });
      const etag = upstream.headers.get('etag');
      if (etag) {
        res.set('ETag', etag);
      }
      res.send(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      res.status(502).set('Cache-Control', 'no-store').json({ error: 'api_unreachable' });
    }
  });

  return router;
}
