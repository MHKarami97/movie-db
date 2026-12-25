import { Hono } from 'hono';
import { WorkerBindings, WORKER_CONFIG } from '../config.js';
import { mapSearchPerson, normalizePersonDetail } from '../personNormalizer.js';

export const personRoute = new Hono<{ Bindings: WorkerBindings }>();

/* eslint-disable @typescript-eslint/no-explicit-any */

personRoute.get('/api/person/:id', async (c) => {
  const idStr = c.req.param('id');
  if (!/^[1-9]\d*$/.test(idStr)) {
    return c.text('Invalid person ID. Must be a positive integer.', 400);
  }

  const token = c.env.TMDB_READ_TOKEN;
  if (!token) {
    return c.text('Worker configuration error: TMDB_READ_TOKEN secret is not set.', 500);
  }

  const url = `${WORKER_CONFIG.tmdbApiBaseUrl}/person/${idStr}?language=en-US&append_to_response=combined_credits,external_ids,translations`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/json'
      }
    });

    if (res.status === 404) {
      const headers = new Headers();
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Cache-Control', `public, max-age=${WORKER_CONFIG.person404CacheMaxAgeSeconds}`);
      return new Response('Person not found on TMDB.', { status: 404, headers });
    }

    if (!res.ok) {
      return new Response(`TMDB error HTTP ${res.status}`, {
        status: 502,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store'
        }
      });
    }

    const rawData: any = await res.json();
    const normalized = normalizePersonDetail(rawData);

    const headers = new Headers();
    headers.set('Content-Type', 'application/json; charset=utf-8');
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Cache-Control', `public, max-age=${WORKER_CONFIG.personCacheMaxAgeSeconds}`);

    return new Response(JSON.stringify(normalized), { status: 200, headers });
  } catch (err) {
    return new Response(`Failed to fetch person from TMDB: ${String(err)}`, {
      status: 502,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store'
      }
    });
  }
});

personRoute.get('/api/search/person', async (c) => {
  const q = c.req.query('q')?.trim();
  if (!q || q.length < 1 || q.length > 100) {
    return c.text('Query parameter "q" must be between 1 and 100 characters.', 400);
  }

  const token = c.env.TMDB_READ_TOKEN;
  if (!token) {
    return c.text('Worker configuration error: TMDB_READ_TOKEN secret is not set.', 500);
  }

  const url = new URL(`${WORKER_CONFIG.tmdbApiBaseUrl}/search/person`);
  url.searchParams.set('query', q);
  url.searchParams.set('include_adult', 'false');

  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/json'
      }
    });

    if (!res.ok) {
      return c.text(`TMDB person search failed with status ${res.status}`, 502, {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*'
      });
    }

    const data: any = await res.json();
    const results = (Array.isArray(data.results) ? data.results : [])
      .filter((item: any) => item && typeof item.id === 'number')
      .map(mapSearchPerson);

    return c.json(
      {
        query: q,
        page: data.page || 1,
        totalResults: data.total_results || results.length,
        results
      },
      200,
      {
        'Cache-Control': `public, max-age=${WORKER_CONFIG.searchEdgeCacheSeconds}`,
        'Access-Control-Allow-Origin': '*'
      }
    );
  } catch (err) {
    return c.text(`Person search request error: ${String(err)}`, 502, {
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    });
  }
});

personRoute.get('/api/people/popular', async (c) => {
  const pageParam = c.req.query('page') ?? '1';
  if (!/^[1-9]\d*$/.test(pageParam) || Number(pageParam) > 500) {
    return c.text('Query parameter "page" must be an integer between 1 and 500.', 400);
  }
  const page = Number(pageParam);

  const token = c.env.TMDB_READ_TOKEN;
  if (!token) {
    return c.text('Worker configuration error: TMDB_READ_TOKEN secret is not set.', 500);
  }

  const url = new URL(`${WORKER_CONFIG.tmdbApiBaseUrl}/person/popular`);
  url.searchParams.set('page', String(page));
  url.searchParams.set('language', 'en-US');

  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/json'
      }
    });

    if (!res.ok) {
      return c.text(`TMDB popular people failed with status ${res.status}`, 502, {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*'
      });
    }

    const data: any = await res.json();
    const results = (Array.isArray(data.results) ? data.results : [])
      .filter((item: any) => item && typeof item.id === 'number')
      .map(mapSearchPerson);

    return c.json(
      {
        page: data.page || page,
        totalPages: data.total_pages || 0,
        totalResults: data.total_results || results.length,
        results
      },
      200,
      {
        'Cache-Control': `public, max-age=${WORKER_CONFIG.searchEdgeCacheSeconds}`,
        'Access-Control-Allow-Origin': '*'
      }
    );
  } catch (err) {
    return c.text(`Popular people request error: ${String(err)}`, 502, {
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    });
  }
});
