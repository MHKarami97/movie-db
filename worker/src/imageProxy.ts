import { Context } from 'hono';

/**
 * Shared helpers for the worker's image proxies (TMDB posters and YouTube
 * thumbnails).
 *
 * Both proxies answer from the edge cache, race a slow upstream against a
 * deadline, and answer with a deterministic ETag so reloads cost a cheap 304.
 *
 * Images are buffered in memory before they are sent (and before they are
 * cached) instead of being streamed straight from `fetch`/Cache API. Streaming
 * those bodies through the Worker reproducibly stalled large images after
 * ~90 KB, so the browser kept waiting for bytes that never arrived and the
 * poster simply never painted. A buffered response has a correct
 * `Content-Length` and a single consumer, which removes that failure mode.
 */

// A stalled upstream connection can hang far beyond the client's patience, so
// the response is raced against a deadline and the work continues in the
// background: the client gets a retryable answer instead of a pending image,
// and the retry finds the finished copy in the edge cache.
const UPSTREAM_DEADLINE_MS = 8_000;
const UPSTREAM_ABORT_MS = 30_000;
// Reading a previously cached body should be instant; a slow read means the
// entry is damaged (for example truncated by an older deployment), not slow.
const CACHED_BODY_DEADLINE_MS = 3_000;
// The app never requests anything close to this (largest is w780 at ~200 KB);
// the cap only keeps a hostile or accidental huge file out of the isolate.
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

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

function timeoutError(message = 'Upstream image request timed out'): Error {
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

/**
 * Waits for `work`, but never longer than `ms`.
 *
 * Upstream image hosts can be slow from some Worker locations. Blocking the
 * client that long starves the browser's connection pool, so the answer is
 * returned early while the work keeps running in the background.
 */
export async function withDeadline<T>(work: Promise<T>, ms = UPSTREAM_DEADLINE_MS): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const deadline = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => reject(timeoutError()), ms);
  });

  try {
    return await Promise.race([work, deadline]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

type UpstreamOutcome =
  | { kind: 'ok'; bytes: ArrayBuffer; contentType: string | null }
  | { kind: 'not-found' }
  | { kind: 'failed'; status: number; retryAfter: string | null };

export interface UpstreamJob {
  /** Settles when the upstream answered (or failed); never rejects. */
  result: Promise<UpstreamOutcome>;
  /** Kept alive with `waitUntil` so a slow answer still reaches the cache. */
  background: Promise<void>;
}

interface CacheWriteOptions {
  cacheKey: Request;
  cache: Cache;
  cacheControl: string;
  notFoundMessage: string;
  notFoundCacheControl: string;
}

function imageHeaders(
  cacheControl: string,
  etag: string,
  contentType: string | null,
  byteLength: number
): Headers {
  const headers = new Headers(CORS_HEADERS);
  headers.set('Cache-Control', cacheControl);
  headers.set('ETag', etag);
  headers.set('Content-Length', String(byteLength));
  if (contentType) headers.set('Content-Type', contentType);
  return headers;
}

/**
 * Starts the upstream fetch and wires its result into the edge cache.
 *
 * The whole body is read before anything is cached or returned: the clone that
 * used to feed `cache.put` while the response streamed to the client was the
 * source of the stalls described at the top of this file.
 */
export function startUpstreamFetch(
  url: string,
  etag: string,
  cacheControl: string,
  write: CacheWriteOptions
): UpstreamJob {
  const controller = new AbortController();
  const abortId = setTimeout(() => controller.abort(), UPSTREAM_ABORT_MS);

  const result = (async (): Promise<UpstreamOutcome> => {
    try {
      const upstream = await fetch(url, {
        method: 'GET',
        headers: UPSTREAM_REQUEST_HEADERS,
        signal: controller.signal
      });

      if (upstream.status !== 200) {
        await upstream.body?.cancel().catch(() => undefined);
        if (upstream.status === 404) return { kind: 'not-found' };
        return {
          kind: 'failed',
          status: upstream.status,
          retryAfter: upstream.headers.get('retry-after')
        };
      }

      const declared = Number(upstream.headers.get('content-length') ?? '0');
      const contentType = upstream.headers.get('content-type');
      if (declared > MAX_IMAGE_BYTES) {
        await upstream.body?.cancel().catch(() => undefined);
        return { kind: 'failed', status: 502, retryAfter: null };
      }

      const bytes = await upstream.arrayBuffer();
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
        return { kind: 'failed', status: 502, retryAfter: null };
      }

      return { kind: 'ok', bytes, contentType };
    } catch {
      return { kind: 'failed', status: 502, retryAfter: null };
    } finally {
      clearTimeout(abortId);
    }
  })();

  const background = result
    .then(async (outcome) => {
      if (outcome.kind === 'ok') {
        await write.cache.put(
          write.cacheKey,
          new Response(outcome.bytes, {
            status: 200,
            headers: imageHeaders(cacheControl, etag, outcome.contentType, outcome.bytes.byteLength)
          })
        );
        return;
      }

      if (outcome.kind === 'not-found') {
        await write.cache.put(
          write.cacheKey,
          new Response(write.notFoundMessage, {
            status: 404,
            headers: {
              ...CORS_HEADERS,
              'Cache-Control': write.notFoundCacheControl,
              'Content-Length': String(write.notFoundMessage.length)
            }
          })
        );
      }
    })
    .catch(() => {
      // Cache population is best-effort; the client already got an answer.
    });

  return { result, background };
}

export interface ProxyImageOptions {
  upstreamUrl: string;
  etag: string;
  cacheControl: string;
  notFoundMessage: string;
  notFoundCacheControl: string;
}

/**
 * Turns a stored cache entry into a response, or `null` when the entry cannot
 * be trusted (unreadable, slow or truncated) and the caller should refetch.
 */
async function readCachedImage(
  cached: Response,
  notFoundMessage: string
): Promise<Response | null> {
  if (cached.status !== 200 && cached.status !== 404) return null;

  let bytes: ArrayBuffer;
  try {
    bytes = await withDeadline(cached.arrayBuffer(), CACHED_BODY_DEADLINE_MS);
  } catch {
    return null;
  }

  // Every entry written by this worker carries the exact byte length. A missing
  // or mismatching length means the entry was stored by an older deployment
  // that streamed bodies (and could cut them off), so it is refetched instead
  // of being handed to the browser as a broken image.
  const declared = Number(cached.headers.get('content-length') ?? '');
  if (!Number.isFinite(declared) || declared <= 0 || bytes.byteLength !== declared) {
    return null;
  }

  if (cached.status === 404) {
    return new Response(notFoundMessage, {
      status: 404,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': cached.headers.get('cache-control') ?? 'public, max-age=300',
        'Content-Length': String(notFoundMessage.length),
        'X-Cache-Status': 'HIT'
      }
    });
  }

  const headers = new Headers(cached.headers);
  // Older cache entries may predate CORS/CORP headers; always re-assert them
  // so <img crossorigin="anonymous"> (and Workbox) keep working.
  applyCors(headers);
  headers.set('Content-Length', String(bytes.byteLength));
  headers.set('X-Cache-Status', 'HIT');

  return new Response(bytes, { status: 200, headers });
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
    const hit = await readCachedImage(cached, notFoundMessage);
    if (hit) return hit;

    // A damaged entry would hang the image forever, so it is dropped and
    // replaced by a fresh copy below.
    if (typeof cache.delete === 'function') {
      await cache.delete(cacheKey).catch(() => undefined);
    }
  }

  const job = startUpstreamFetch(upstreamUrl, etag, cacheControl, {
    cacheKey,
    cache,
    cacheControl,
    notFoundMessage,
    notFoundCacheControl
  });
  // Keep the isolate alive after the response is sent so a slow upstream answer
  // still populates the cache and the client's retry becomes a HIT.
  c.executionCtx.waitUntil(job.background);

  let outcome: UpstreamOutcome;
  try {
    outcome = await withDeadline(job.result);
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

  if (outcome.kind === 'ok') {
    const headers = imageHeaders(
      cacheControl,
      etag,
      outcome.contentType,
      outcome.bytes.byteLength
    );
    headers.set('X-Cache-Status', 'MISS');
    return new Response(outcome.bytes, { status: 200, headers });
  }

  if (outcome.kind === 'not-found') {
    return new Response(notFoundMessage, {
      status: 404,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': notFoundCacheControl,
        'Content-Length': String(notFoundMessage.length),
        'X-Cache-Status': 'MISS'
      }
    });
  }

  const headers = new Headers(CORS_HEADERS);
  headers.set('Cache-Control', 'no-store');
  headers.set('Retry-After', outcome.retryAfter ?? '2');
  headers.set('X-Cache-Status', 'MISS');
  return new Response('Upstream image request failed', {
    status: outcome.status === 429 ? 503 : 502,
    headers
  });
}
