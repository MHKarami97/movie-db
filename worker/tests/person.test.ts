import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../src/index.js';
import { WORKER_CONFIG } from '../src/config.js';

const demoEnv = { TMDB_READ_TOKEN: 'secret-auth-token', ALLOWED_ORIGIN: '*' };
const dummyCtx = {
  waitUntil() {},
  passThroughOnException() {}
} as any;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('person API routes', () => {
  it('normalizes TMDB person details with credits and Persian biography', async () => {
    const fetchMock = vi.fn(async (_input: any, _init?: any) =>
      jsonResponse({
        id: 5,
        name: 'Test Person',
        profile_path: '/p.jpg',
        biography: 'English bio',
        birthday: '1980-01-02',
        place_of_birth: 'Somewhere',
        popularity: 12.345,
        also_known_as: Array.from({ length: 12 }, (_, i) => `Alias ${i + 1}`),
        external_ids: { imdb_id: 'nm0000005', twitter_id: '' },
        translations: {
          translations: [{ iso_639_1: 'fa', data: { biography: 'بیوگرافی فارسی' } }]
        },
        combined_credits: {
          cast: [
            {
              id: 10,
              media_type: 'movie',
              title: 'Film A',
              original_title: 'Film A',
              release_date: '2020-05-01',
              vote_average: 7.25,
              vote_count: 12,
              poster_path: '/m.jpg',
              genre_ids: [28, 12],
              character: 'Hero'
            }
          ],
          crew: [
            {
              id: 10,
              media_type: 'movie',
              title: 'Film A',
              original_title: 'Film A',
              release_date: '2020-05-01',
              vote_average: 7.25,
              vote_count: 12,
              poster_path: '/m.jpg',
              genre_ids: [28, 12],
              job: 'Director'
            },
            {
              id: 20,
              media_type: 'tv',
              name: 'Show B',
              original_name: 'Show B',
              first_air_date: '2018-01-10',
              vote_average: 6,
              vote_count: 4,
              genre_ids: [18],
              job: 'Producer'
            },
            { id: 30, media_type: 'movie', title: 'Other', job: 'Caterer' }
          ]
        }
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(new Request('http://localhost/api/person/5'), demoEnv, dummyCtx);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe(
      `public, max-age=${WORKER_CONFIG.personCacheMaxAgeSeconds}`
    );
    expect(String(fetchMock.mock.calls[0][0])).toContain('/person/5');
    expect(String(fetchMock.mock.calls[0][0])).toContain('append_to_response=combined_credits,external_ids,translations');

    const body: any = await res.json();
    expect(body.id).toBe(5);
    expect(body.biography).toBe('بیوگرافی فارسی');
    expect(body.popularity).toBe(12.3);
    expect(body.roles).toEqual(['acting', 'directing', 'production']);
    expect(body.alsoKnownAs).toHaveLength(10);
    expect(body.externalIds).toEqual({ imdbId: 'nm0000005' });
    expect(body.credits).toHaveLength(2);
    expect(body.credits[0].title).toBe('Film A');
    expect(body.credits[0].characters).toEqual(['Hero']);
    expect(body.credits[0].jobs).toEqual(['Director']);
    expect(body.credits[1].type).toBe('tv');
    expect(body.credits[1].jobs).toEqual(['Producer']);
  });

  it('validates person id and reports missing token', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const bad = await worker.fetch(new Request('http://localhost/api/person/abc'), demoEnv, dummyCtx);
    expect(bad.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    const noToken = await worker.fetch(new Request('http://localhost/api/person/5'), {} as any, dummyCtx);
    expect(noToken.status).toBe(500);
  });

  it('returns 404 with a cached negative response when person is missing on TMDB', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not found', { status: 404 })));
    const res = await worker.fetch(new Request('http://localhost/api/person/999'), demoEnv, dummyCtx);
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe(
      `public, max-age=${WORKER_CONFIG.person404CacheMaxAgeSeconds}`
    );
  });

  it('searches people and filters known_for to movie/tv', async () => {
    const fetchMock = vi.fn(async (_input: any, _init?: any) =>
      jsonResponse({
        page: 1,
        total_results: 1,
        results: [
          {
            id: 7,
            name: 'Search Person',
            profile_path: '/s.jpg',
            known_for_department: 'Acting',
            popularity: 3.14159,
            gender: 1,
            known_for: [
              { media_type: 'movie', id: 100, title: 'Known Film', poster_path: '/k.jpg' },
              { media_type: 'person', id: 3, name: 'Ignored' }
            ]
          }
        ]
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(new Request('http://localhost/api/search/person?q=test'), demoEnv, dummyCtx);
    expect(res.status).toBe(200);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/search/person?query=test');
    expect(String(fetchMock.mock.calls[0][0])).toContain('include_adult=false');

    const body: any = await res.json();
    expect(body.query).toBe('test');
    expect(body.results).toHaveLength(1);
    expect(body.results[0].name).toBe('Search Person');
    expect(body.results[0].knownFor).toEqual([
      { type: 'movie', id: 100, title: 'Known Film', posterPath: '/k.jpg' }
    ]);
  });

  it('validates person search query', async () => {
    const res = await worker.fetch(new Request('http://localhost/api/search/person?q='), demoEnv, dummyCtx);
    expect(res.status).toBe(400);
    expect(await res.text()).toBe('Query parameter "q" must be between 1 and 100 characters.');
  });

  it('serves popular people with pagination metadata and validates page', async () => {
    const fetchMock = vi.fn(async (_input: any, _init?: any) =>
      jsonResponse({
        page: 2,
        total_pages: 5,
        total_results: 100,
        results: [{ id: 9, name: 'Popular Person', profile_path: null, known_for: [] }]
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(new Request('http://localhost/api/people/popular?page=2'), demoEnv, dummyCtx);
    expect(res.status).toBe(200);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/person/popular?page=2');

    const body: any = await res.json();
    expect(body).toMatchObject({ page: 2, totalPages: 5, totalResults: 100 });
    expect(body.results[0].name).toBe('Popular Person');

    const bad = await worker.fetch(new Request('http://localhost/api/people/popular?page=0'), demoEnv, dummyCtx);
    expect(bad.status).toBe(400);
  });

  it('includes normalized crew in live title fallback', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          id: 10,
          title: 'Live Title',
          credits: {
            cast: [{ id: 1, name: 'Actor', character: 'Lead', profile_path: '/a.jpg' }],
            crew: [
              { id: 2, name: 'Director', job: 'Director', profile_path: '/d.jpg' },
              { id: 3, name: 'Grip', job: 'Grip' }
            ]
          }
        })
      )
    );

    const res = await worker.fetch(new Request('http://localhost/api/title/movie/10'), demoEnv, dummyCtx);
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.cast).toEqual([{ id: 1, name: 'Actor', character: 'Lead', profilePath: '/a.jpg' }]);
    expect(body.crew).toEqual([{ id: 2, name: 'Director', job: 'Director', profilePath: '/d.jpg' }]);
  });
});
