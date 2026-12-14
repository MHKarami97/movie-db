import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../src/index.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const dummyEnv = {
  TMDB_READ_TOKEN: 'secret-auth-token',
  ALLOWED_ORIGIN: '*'
};

function createCtx(pending: Promise<unknown>[] = []) {
  return {
    waitUntil: (promise: Promise<unknown>) => {
      pending.push(promise);
    },
    passThroughOnException: () => {}
  } as any;
}

describe('YouTube thumbnail proxy route', () => {
  it('rejects invalid video ids with 400', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/ytimg/short/mqdefault.jpg'),
      dummyEnv,
      createCtx()
    );

    expect(res.status).toBe(400);
    expect(await res.text()).toContain('Invalid YouTube video id');
  });

  it('rejects disallowed thumbnail qualities with 400', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/ytimg/dQw4w9WgXcQ/maxresdefault.jpg'),
      dummyEnv,
      createCtx()
    );

    expect(res.status).toBe(400);
    expect(await res.text()).toContain('Invalid thumbnail quality');
  });

  it('proxies i.ytimg.com and caches with a stable ETag', async () => {
    const cachedResponses: Response[] = [];
    const pending: Promise<unknown>[] = [];
    const fetchedUrls: string[] = [];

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
      vi.fn(async (input: RequestInfo | URL) => {
        fetchedUrls.push(String(input));
        return new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'content-type': 'image/jpeg', 'content-length': '3' }
        });
      })
    );

    const res = await worker.fetch(
      new Request('http://localhost/ytimg/dQw4w9WgXcQ/mqdefault.jpg'),
      dummyEnv,
      createCtx(pending)
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('ETag')).toBe('"yt-dQw4w9WgXcQ-mqdefault.jpg"');
    expect(res.headers.get('Cache-Control')).toContain('max-age=2592000');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
    expect(res.headers.get('X-Cache-Status')).toBe('MISS');
    expect(fetchedUrls).toEqual(['https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg']);

    await Promise.all(pending);
    expect(cachedResponses).toHaveLength(1);
  });

  it('uses the default quality when none is given', async () => {
    const fetchedUrls: string[] = [];

    vi.stubGlobal('caches', {
      default: { match: async () => undefined, put: async () => {} }
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        fetchedUrls.push(String(input));
        return new Response(new Uint8Array([1]), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' }
        });
      })
    );

    const res = await worker.fetch(
      new Request('http://localhost/ytimg/dQw4w9WgXcQ'),
      dummyEnv,
      createCtx()
    );

    expect(res.status).toBe(200);
    expect(fetchedUrls).toEqual(['https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg']);
  });

  it('serves a cached thumbnail on HIT without contacting YouTube', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('caches', {
      default: {
        match: async () =>
          new Response(new Uint8Array([9]), {
            status: 200,
            headers: { 'content-type': 'image/jpeg', 'content-length': '1' }
          }),
        put: async () => {}
      }
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(
      new Request('http://localhost/ytimg/dQw4w9WgXcQ/hqdefault.jpg'),
      dummyEnv,
      createCtx()
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Cache-Status')).toBe('HIT');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 304 without contacting YouTube when If-None-Match matches', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('caches', {
      default: { match: async () => undefined, put: async () => {} }
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(
      new Request('http://localhost/ytimg/dQw4w9WgXcQ/mqdefault.jpg', {
        headers: { 'If-None-Match': '"yt-dQw4w9WgXcQ-mqdefault.jpg"' }
      }),
      dummyEnv,
      createCtx()
    );

    expect(res.status).toBe(304);
    expect(await res.text()).toBe('');
    expect(res.headers.get('ETag')).toBe('"yt-dQw4w9WgXcQ-mqdefault.jpg"');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles the OPTIONS preflight with CORS headers', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/ytimg/dQw4w9WgXcQ/mqdefault.jpg', { method: 'OPTIONS' }),
      dummyEnv,
      createCtx()
    );

    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
  });
});
