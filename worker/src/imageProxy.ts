import { Context } from 'hono';

/**
 * Shared helpers for the worker's image proxies (TMDB posters and YouTube
 * thumbnails).
 *
 * Both proxies race a slow upstream against a hard deadline, keep the fetch
 * alive in the background so a slow answer still reaches the edge cache, and
 * answer with a deterministic ETag so reloads cost a cheap 304.
 */

// A stalled upstream connection can hang far beyond the client's patience, so
// the response is raced against a hard deadline and the work continues in the
// background: the client gets a quick retry-able answer instead of a pending
// image, and the retry finds the entry in the edge cache.
const UPSTREAM_DEADLINE_MS = 4_000;
const UPSTREAM_ABORT_MS = 30_000;
const UPSTREAM_REQUEST_HEADERS: Record<string, string> = {
  'User-Agent': 'Cloudflare-Worker-Image-Proxy',
  Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
};

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Cross-Origin-Resource-Policy': 'cross-origin'
};

export function applyCors(headers: Headers): void {
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
}

/** Stable short hash used to build deterministic image ETags. */
export function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function etagMatches(ifNoneMatch: string, etag: string): boolean {
  const normalize = (value: string): string => value.trim().replace(/^W\//i, '');
  const target = normalize(etag);

  return ifNoneMatch
    .split(',')
    .some((candidate) => candidate.trim() === '*' || normalize(candidate) === target);
}

function timeoutError(): Error {
  const error = new Error('Upstream image request timed out');
  error.name = 'AbortError';
  return error;
}

/**
 * Waits for the upstream response, but never longer than the deadline.
 *
 * Upstream image hosts can take 10 s or more from some Worker locations.
 * Blocking the client that long starves the browser's per-origin connection
 * pool, so the answer is returned early and the fetch is left running in the
 * background instead of being aborted.
 */
export async function withDeadline(response: Promise<Response>): Promise<Response> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const deadline = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => reject(timeoutError()), UPSTREAM_DEADLINE_MS);
  });

  try {
    return await Promise.race([response, deadline]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export interface UpstreamJob {
  /** Settles when the upstream answers (or fails). */
  response: Promise<Response>;
  /** Kept alive with `waitUntil` so a slow response still reaches the cache. */
  background: Promise<void>;
}

/**
 * Starts the upstream fetch and wires its result into the edge cache.
 *
 * The cache write is intentionally detached from the client response: when the
 * upstream is slow, the client gets a fast 504/retry, while the in-flight fetch
 * still completes and stores the image, so the retry is a cache HIT.
 */
export function startUpstreamFetch(
  url: string,
  cacheKey: Request,
  cache: Cache,
  cacheControl: string,
  etag: string
): UpstreamJob {
  const controller = new AbortController();
  const abortId = setTimeout(() => controller.abort(), UPSTREAM_ABORT_MS);

  const response = fetch(url, {
    method: 'GET',
    headers: UPSTREAM_REQUEST_HEADERS,
    signal: controller.signal
  }).finally(() => clearTimeout(abortId));

  const background = response
    .then(async (upstream) => {
      if (upstream.status !== 200) return;

      const headers = new Headers(CORS_HEADERS);
      headers.set('Cache-Control', cacheControl);
      headers.set('ETag', etag);
      const contentType = upstream.headers.get('content-type');
      if (contentType) headers.set('Content-Type', contentType);

      // Clone immediately: the original body streams to the client.
      const body = upstream.clone().body;
      await cache.put(cacheKey, new Response(body, { status: 200, headers }));
    })
    .catch(() => {
      // Cache population is best-effort; the client already got an answer.
    });

  return { response, background };
}

export interface ProxyImageOptions {
  upstreamUrl: string;
  etag: string;
  cacheControl: string;
  notFoundMessage: string;
  notFoundCacheControl: string;
}

/**
 * Proxies one immutable image through the edge cache.
 *
 * Validation and upstream-URL building stay in the calling route; this handles
 * the shared ETag / edge-cache / deadline flow and always returns a response.
 */
export async function proxyImage(c: Context, options: ProxyImageOptions): Promise<Response> {
  const { upstreamUrl, etag, cacheControl, notFoundMessage, notFoundCacheControl } = options;

  const ifNoneMatch = c.req.header('if-none-match');
  if (ifNoneMatch && etagMatches(ifNoneMatch, etag)) {
    return new Response(null, {
      status: 304,
      headers: { ...CORS_HEADERS, ETag: etag, 'Cache-Control': cacheControl }
    });
  }

  // Canonical cache key: drop the query string so retries/cache-busters reuse
  // the same edge entry instead of forcing another origin fetch.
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
    // Older cache entries may predate CORS/CORP headers; always re-assert them
    // so <img crossorigin="anonymous"> (and Workbox) keep working.
    applyCors(hit.headers);
    hit.headers.set('X-Cache-Status', 'HIT');
    return hit;
  }

  const job = startUpstreamFetch(upstreamUrl, cacheKey, cache, cacheControl, etag);
  // Keep the isolate alive after the response is sent so a slow upstream answer
  // still populates the cache and the client's retry becomes a HIT.
  c.executionCtx.waitUntil(job.background);

  let upstreamRes: Response;
  try {
    upstreamRes = await withDeadline(job.response);
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'AbortError';
    return new Response(timedOut ? 'Upstream image is still loading' : 'Upstream image request failed', {
      status: timedOut ? 504 : 502,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'no-store',
        'Retry-After': '1',
        'X-Cache-Status': 'MISS'
      }
    });
  }

  if (upstreamRes.status === 200) {
    const headers = new Headers(CORS_HEADERS);
    headers.set('Cache-Control', cacheControl);
    headers.set('ETag', etag);
    headers.set('X-Cache-Status', 'MISS');

    const contentType = upstreamRes.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);

    const contentLength = upstreamRes.headers.get('content-length');
    if (contentLength) headers.set('Content-Length', contentLength);

    // The cache write already happens in `job.background`.
    return new Response(upstreamRes.body, { status: 200, headers });
  }

  if (upstreamRes.status === 404) {
    const headers = new Headers(CORS_HEADERS);
    headers.set('Cache-Control', notFoundCacheControl);
    headers.set('X-Cache-Status', 'MISS');
    return new Response(notFoundMessage, { status: 404, headers });
  }

  const headers = new Headers(CORS_HEADERS);
  headers.set('Cache-Control', 'no-store');
  headers.set('Retry-After', upstreamRes.headers.get('retry-after') ?? '2');
  headers.set('X-Cache-Status', 'MISS');
  return new Response(upstreamRes.body, {
    status: upstreamRes.status === 429 ? 503 : 502,
    headers
  });
}
