import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../src/index.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Worker Routes & Validation (Zero-D1)', () => {
  const dummyEnv = {
    TMDB_READ_TOKEN: 'secret-auth-token',
    ALLOWED_ORIGIN: '*'
  };

  const dummyCtx = {
    waitUntil: () => {},
    passThroughOnException: () => {}
  } as any;

  function createCtx(pending: Promise<unknown>[] = []) {
    return {
      waitUntil: (promise: Promise<unknown>) => {
        pending.push(promise);
      },
      passThroughOnException: () => {}
    } as any;
  }

  it('rejects disallowed image sizes with 400', async () => {
    const req = new Request('http://localhost/img/w99999/poster.jpg');
    const res = await worker.fetch(req, dummyEnv, dummyCtx);

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain('Invalid image size');
  });

  it('rejects invalid image paths with 400', async () => {
    const req = new Request('http://localhost/img/w500/not-an-image.txt');
    const res = await worker.fetch(req, dummyEnv, dummyCtx);

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain('Invalid image path format');
  });

  it('rejects invalid title types with 400', async () => {
    const req = new Request('http://localhost/api/title/podcast/123');
    const res = await worker.fetch(req, dummyEnv, dummyCtx);

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain("Invalid media type. Must be 'movie' or 'tv'");
  });

  it('rejects non-numeric title IDs with 400', async () => {
    const req = new Request('http://localhost/api/title/movie/abc');
    const res = await worker.fetch(req, dummyEnv, dummyCtx);

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain('Invalid title ID');
  });

  it('rejects empty search queries with 400', async () => {
    const req = new Request('http://localhost/api/search?q=');
    const res = await worker.fetch(req, dummyEnv, dummyCtx);

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain('Query parameter "q" must be between 1 and 100 characters');
  });

  it('returns health check status with zero-d1-cache mode', async () => {
    const req = new Request('http://localhost/health');
    const res = await worker.fetch(req, dummyEnv, dummyCtx);

    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    expect(data.status).toBe('ok');
    expect(data.mode).toBe('zero-d1-cache');
  });

  it('handles image preflight OPTIONS request with CORS and CORP headers', async () => {
    const req = new Request('http://localhost/img/w185/test.jpg', { method: 'OPTIONS' });
    const res = await worker.fetch(req, dummyEnv, dummyCtx);

    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
  });

  it('caches proxied images with a stable ETag and immutable headers', async () => {
    const cachedResponses: Response[] = [];
    const pending: Promise<unknown>[] = [];

    vi.stubGlobal('caches', {
      default: {
        match: async () => undefined,
        put: async (_request: Request, response: Response) => {
          await response.arrayBuffer();
          cachedResponses.push(response);
        }
      }
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: { 'content-type': 'image/jpeg', 'content-length': '3' }
          })
      )
    );

    const res = await worker.fetch(
      new Request('http://localhost/img/w185/poster.jpg'),
      dummyEnv,
      createCtx(pending)
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('ETag')).toMatch(/^"tmdb-w185-[0-9a-f]{8}"$/);
    expect(res.headers.get('Cache-Control')).toContain('immutable');
    expect(res.headers.get('X-Cache-Status')).toBe('MISS');

    await Promise.all(pending);

    expect(cachedResponses).toHaveLength(1);
    expect(cachedResponses[0].headers.get('ETag')).toBe(res.headers.get('ETag'));
  });

  it('re-asserts CORS headers on cache hits', async () => {
    vi.stubGlobal('caches', {
      default: {
        match: async () =>
          new Response(new Uint8Array([1]), {
            status: 200,
            headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=60' }
          }),
        put: async () => {}
      }
    });

    const res = await worker.fetch(
      new Request('http://localhost/img/w185/poster.jpg'),
      dummyEnv,
      createCtx()
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
    expect(res.headers.get('X-Cache-Status')).toBe('HIT');
  });

  it('answers 504 quickly and still populates the cache when TMDB is slow', async () => {
    vi.useFakeTimers();
    const stored: Array<{ key: string; bytes: number }> = [];

    vi.stubGlobal('caches', {
      default: {
        match: async () => undefined,
        put: async (request: Request, response: Response) => {
          const buffer = await response.arrayBuffer();
          stored.push({ key: request.url, bytes: buffer.byteLength });
        }
      }
    });

    // A slow TMDB: answers only after the client deadline has already passed.
    let resolveUpstream: ((response: Response) => void) | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveUpstream = resolve;
          })
      )
    );

    const pending: Promise<unknown>[] = [];
    const pendingRes = worker.fetch(
      new Request('http://localhost/img/w500/slow.jpg'),
      dummyEnv,
      createCtx(pending)
    );

    await vi.advanceTimersByTimeAsync(5_000);
    const res = await pendingRes;

    expect(res.status).toBe(504);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Retry-After')).toBe('1');

    // The detached fetch is kept alive and finishes after the client gave up.
    resolveUpstream?.(
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'content-type': 'image/jpeg' }
      })
    );
    await vi.advanceTimersByTimeAsync(0);
    await Promise.all(pending);

    expect(stored).toEqual([
      { key: 'http://localhost/img/w500/slow.jpg', bytes: 4 }
    ]);
  });

  it('answers 304 without contacting the upstream when If-None-Match matches', async () => {
    vi.stubGlobal('caches', {
      default: {
        match: async () => undefined,
        put: async () => {}
      }
    });

    const fetchMock = vi.fn(
      async () =>
        new Response(new Uint8Array([1]), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' }
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const first = await worker.fetch(
      new Request('http://localhost/img/w500/poster.jpg'),
      dummyEnv,
      createCtx()
    );
    const etag = first.headers.get('ETag');
    expect(etag).toBeTruthy();

    fetchMock.mockClear();

    const second = await worker.fetch(
      new Request('http://localhost/img/w500/poster.jpg', {
        headers: { 'If-None-Match': etag ?? '' }
      }),
      dummyEnv,
      createCtx()
    );

    expect(second.status).toBe(304);
    expect(await second.text()).toBe('');
    expect(second.headers.get('ETag')).toBe(etag);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
