import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from './app';

const app = createApiApp();

function normalizeVercelApiUrl(req: IncomingMessage): string {
  const rawUrl = req.url || '/';
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    const rewrittenSubPath = parsed.searchParams.get('__path');

    if (rewrittenSubPath !== null) {
      parsed.searchParams.delete('__path');
      const cleanSub = rewrittenSubPath.replace(/^\/+/, '');
      const remainingQuery = parsed.searchParams.toString();
      const targetPath = cleanSub ? `/api/${cleanSub}` : '/api/health';
      return `${targetPath}${remainingQuery ? `?${remainingQuery}` : ''}`;
    }

    if (parsed.pathname === '/api/index' || parsed.pathname === '/api/index/') {
      const originalHeader =
        (req.headers['x-vercel-original-url'] as string | undefined) ||
        (req.headers['x-forwarded-uri'] as string | undefined);
      if (originalHeader && originalHeader.startsWith('/api')) {
        return originalHeader;
      }
      const remainingQuery = parsed.searchParams.toString();
      return `/api/health${remainingQuery ? `?${remainingQuery}` : ''}`;
    }

    if (!parsed.pathname.startsWith('/api')) {
      const cleanPath = parsed.pathname.replace(/^\/+/, '');
      const remainingQuery = parsed.searchParams.toString();
      return `/api/${cleanPath}${remainingQuery ? `?${remainingQuery}` : ''}`;
    }

    return rawUrl;
  } catch {
    return rawUrl.startsWith('/api') ? rawUrl : `/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    res.once('finish', done);
    res.once('close', done);

    try {
      req.url = normalizeVercelApiUrl(req);
      if (req.readableEnded && Object.prototype.hasOwnProperty.call(req, 'body')) {
        (req as IncomingMessage & { _body?: boolean })._body = true;
      }
      app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
    } catch (err) {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: 'server_error',
            message: err instanceof Error ? err.message : 'Unexpected server error',
          }),
        );
      }
      done();
    }
  });
}
