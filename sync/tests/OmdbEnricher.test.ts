import { describe, expect, it } from 'vitest';
import { OmdbLookupResult, OmdbRawResponse } from '../src/client/OmdbClient.js';
import { OmdbEnricher } from '../src/services/OmdbEnricher.js';
import { OmdbConfig } from '../src/config.js';
import { TitleDetail } from '../src/types.js';

const NOW = Date.parse('2026-12-10T08:00:00Z');

const SAMPLE: OmdbRawResponse = {
  Title: 'Guardians of the Galaxy: Vol. 2',
  Year: '2017',
  Rated: 'PG-13',
  Released: '05 May 2017',
  Runtime: '136 min',
  Genre: 'Action, Adventure, Comedy',
  Director: 'James Gunn',
  Writer: 'James Gunn, Dan Abnett, Andy Lanning',
  Actors: 'Chris Pratt, Zoe Saldaña, Dave Bautista',
  Plot: 'The Guardians struggle to keep together...',
  Awards: 'Nominated for 1 Oscar. 15 wins & 62 nominations total',
  Ratings: [
    { Source: 'Internet Movie Database', Value: '7.6/10' },
    { Source: 'Rotten Tomatoes', Value: '85%' },
    { Source: 'Metacritic', Value: '67/100' }
  ],
  Metascore: '67',
  imdbRating: '7.6',
  imdbVotes: '849,165',
  imdbID: 'tt3896198',
  Type: 'movie',
  BoxOffice: '$389,813,101',
  Production: 'N/A',
  Response: 'True'
};

function config(overrides: Partial<OmdbConfig> = {}): OmdbConfig {
  return {
    ttlDays: 7,
    budgetPerRun: 400,
    requestTimeoutMs: 1000,
    maxRetries: 0,
    baseRetryDelayMs: 0,
    minRequestIntervalMs: 0,
    maxConsecutiveFailures: 10,
    ...overrides
  };
}

class FakeClient {
  public calls: string[] = [];
  private readonly handler: (id: string) => Promise<OmdbLookupResult>;

  constructor(handler?: (id: string) => Promise<OmdbLookupResult>) {
    this.handler = handler ?? (async () => ({ status: 'ok', data: { ...SAMPLE } }));
  }

  public isEnabled(): boolean {
    return true;
  }

  public async lookup(id: string): Promise<OmdbLookupResult> {
    this.calls.push(id);
    return this.handler(id);
  }
}

function title(id: number, overrides: Partial<TitleDetail> = {}): TitleDetail {
  return {
    id,
    type: 'movie',
    title: `Title ${id}`,
    originalTitle: `Title ${id}`,
    overview: '',
    tagline: '',
    runtime: 120,
    status: 'Released',
    genres: [],
    countries: [],
    languages: [],
    companies: [],
    keywords: [],
    cast: [],
    videos: [],
    releaseDates: {},
    watchProviders: {},
    externalIds: { imdbId: `tt${1000000 + id}` },
    translations: {},
    theatricalDate: null,
    digitalDate: null,
    gapDays: null,
    regionGaps: {},
    posterPath: null,
    backdropPath: null,
    rating: 0,
    voteCount: 0,
    fetchedAt: 0,
    ...overrides
  };
}

describe('OmdbEnricher', () => {
  it('maps the OMDb response into the compact stored shape', () => {
    const data = OmdbEnricher.toOmdbData(SAMPLE, NOW);

    expect(data).toMatchObject({
      imdbId: 'tt3896198',
      rated: 'PG-13',
      runtimeMinutes: 136,
      genres: ['Action', 'Adventure', 'Comedy'],
      director: 'James Gunn',
      writers: ['James Gunn', 'Dan Abnett', 'Andy Lanning'],
      imdbRating: 7.6,
      imdbVotes: 849165,
      rtScore: 85,
      metascore: 67,
      boxOffice: '$389,813,101',
      fetchedAt: NOW
    });
    expect(data.production).toBeUndefined();
  });

  it('enriches stale titles, remembers misses and respects the per-run budget', async () => {
    const titles = [
      title(1, { omdbCheckedAt: NOW - 8 * 86400 * 1000, popularity: 10 }),
      title(2, { omdbCheckedAt: NOW - 8 * 86400 * 1000, popularity: 90 }),
      title(3, { omdbCheckedAt: NOW - 1 * 86400 * 1000 }),
      title(4, { externalIds: {} })
    ];

    const client = new FakeClient(async (id) => {
      if (id === 'tt1000002') return { status: 'missing' };
      return { status: 'ok', data: { ...SAMPLE, imdbID: id } };
    });

    const { result, changed } = await new OmdbEnricher(client, config({ budgetPerRun: 2 }), NOW).enrich(titles);

    // Only titles 1 and 2 are eligible; title 3 is fresh and title 4 has no id.
    expect(result.eligible).toBe(2);
    expect(result.attempted).toBe(2);
    expect(result.enriched).toBe(1);
    expect(result.missing).toBe(1);
    expect(result.skipped).toBe(0);
    // Both are equally old; the more popular title is looked up first.
    expect(client.calls).toEqual(['tt1000002', 'tt1000001']);
    expect(changed.map((t) => t.id).sort()).toEqual([1, 2]);

    expect(titles[0].omdb?.rtScore).toBe(85);
    expect(titles[0].omdbCheckedAt).toBe(NOW);
    expect(titles[1].omdb).toBeNull();
    expect(titles[1].omdbCheckedAt).toBe(NOW);
    expect(titles[2].omdbCheckedAt).toBe(NOW - 86400 * 1000);
    expect(titles[3].omdbCheckedAt).toBeUndefined();
  });

  it('does not mark a title as checked when the request fails', async () => {
    const client = new FakeClient(async () => ({ status: 'error', message: 'quota' }));
    const titles = [title(1), title(2)];

    const { result, changed } = await new OmdbEnricher(
      client,
      config({ maxConsecutiveFailures: 5 }),
      NOW
    ).enrich(titles);

    expect(result.failed).toBe(2);
    expect(result.stoppedEarly).toBe(false);
    expect(changed).toHaveLength(0);
    expect(titles.every((t) => t.omdbCheckedAt === undefined)).toBe(true);
  });

  it('stops early after too many consecutive failures', async () => {
    const client = new FakeClient(async () => ({ status: 'error', message: 'quota' }));
    const titles = [title(1), title(2), title(3), title(4)];

    const { result } = await new OmdbEnricher(
      client,
      config({ maxConsecutiveFailures: 2 }),
      NOW
    ).enrich(titles);

    expect(result.failed).toBe(2);
    expect(result.attempted).toBe(2);
    expect(result.stoppedEarly).toBe(true);
    expect(client.calls).toHaveLength(2);
  });

  it('does nothing when the client is disabled', async () => {
    const client = new FakeClient();
    (client as unknown as { isEnabled: () => boolean }).isEnabled = () => false;

    const { result, changed } = await new OmdbEnricher(client, config(), NOW).enrich([title(1)]);

    expect(result.enabled).toBe(false);
    expect(result.attempted).toBe(0);
    expect(changed).toHaveLength(0);
    expect(client.calls).toHaveLength(0);
  });
});
