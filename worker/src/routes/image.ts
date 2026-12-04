import { Hono } from 'hono';
import { ALLOWED_IMAGE_SIZES, WORKER_CONFIG } from '../config.js';

export const imageRoute = new Hono();

const PATH_REGEX = /^\/[a-zA-Z0-9_\-\.]+\.(jpg|jpeg|png|webp|svg)$/i;
const UPSTREAM_TIMEOUT_MS = 10_000;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Cross-Origin-Resource-Policy': 'cross-origin'
};

imageRoute.options('/img/:size/*', () => {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, If-None-Match, Range',
      'Access-Control-Max-Age': '86400'
    }
  });
});

imageRoute.get('/img/:size/*', async (c) => {
  const size = c.req.param('size');
  const rawPath = c.req.path.replace(`/img/${size}`, '');
  const cleanPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

  if (!ALLOWED_IMAGE_SIZES.has(size)) {
    return c.text(`Invalid image size: '${size}'. Allowed: ${Array.from(ALLOWED_IMAGE_SIZES).join(', ')}`, 400);
  }

  if (!PATH_REGEX.test(cleanPath)) {
    return c.text(`Invalid image path format: '${cleanPath}'`, 400);
  }

  // Canonical cache key: drop the query string so retries/cache-busters reuse
  // the same edge entry instead of forcing another TMDB origin fetch.
  const requestUrl = new URL(c.req.url);
  const cacheKey = new Request(`${requestUrl.origin}${requestUrl.pathname}`, { method: 'GET' });
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    const hit = new Response(cached.body, {
      status: cached.status,
      statusText: cached.statusText,
      headers: new Headers(cached.headers)
    });
    hit.headers.set('X-Cache-Status', 'HIT');
    return hit;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  let tmdbRes: Response;
  try {
    tmdbRes = await fetch(`${WORKER_CONFIG.tmdbImageBaseUrl}/${size}${cleanPath}`, {
      method: 'GET',
      headers: {
        'User-Agent': 'Cloudflare-Worker-TMDB-Image-Proxy',
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
      },
      signal: controller.signal
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return new Response(aborted ? 'Upstream image request timed out' : 'Upstream image request failed', {
      status: aborted ? 504 : 502,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'no-store',
        'Retry-After': '2',
        'X-Cache-Status': 'MISS'
      }
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (tmdbRes.status === 200) {
    const headers = new Headers(CORS_HEADERS);
    headers.set('Cache-Control', `public, max-age=${WORKER_CONFIG.imageCacheMaxAgeSeconds}, immutable`);
    headers.set('X-Cache-Status', 'MISS');

    const contentType = tmdbRes.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);

    const etag = tmdbRes.headers.get('etag');
    if (etag) headers.set('ETag', etag);

    const contentLength = tmdbRes.headers.get('content-length');
    if (contentLength) headers.set('Content-Length', contentLength);

    const response = new Response(tmdbRes.body, { status: 200, headers });
    // Store a clone at the canonical key; the original stream goes to the client.
    c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }

  if (tmdbRes.status === 404) {
    const headers = new Headers(CORS_HEADERS);
    headers.set('Cache-Control', `public, max-age=${WORKER_CONFIG.image404CacheMaxAgeSeconds}`);
    headers.set('X-Cache-Status', 'MISS');
    return new Response('Image not found on TMDB', { status: 404, headers });
  }

  const headers = new Headers(CORS_HEADERS);
  headers.set('Cache-Control', 'no-store');
  headers.set('Retry-After', tmdbRes.headers.get('retry-after') ?? '2');
  headers.set('X-Cache-Status', 'MISS');
  return new Response(tmdbRes.body, {
    status: tmdbRes.status === 429 ? 503 : 502,
    headers
  });
});
