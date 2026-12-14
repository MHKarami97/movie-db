import { CONFIG, OmdbConfig } from '../config.js';

export interface OmdbRawRating {
  Source?: string;
  Value?: string;
}

export interface OmdbRawResponse {
  Response?: string;
  Error?: string;
  Title?: string;
  Year?: string;
  Rated?: string;
  Released?: string;
  Runtime?: string;
  Genre?: string;
  Director?: string;
  Writer?: string;
  Actors?: string;
  Plot?: string;
  Language?: string;
  Country?: string;
  Awards?: string;
  Poster?: string;
  Ratings?: OmdbRawRating[];
  Metascore?: string;
  imdbRating?: string;
  imdbVotes?: string;
  imdbID?: string;
  Type?: string;
  DVD?: string;
  BoxOffice?: string;
  Production?: string;
  totalSeasons?: string;
  Website?: string;
}

export type OmdbLookupResult =
  | { status: 'ok'; data: OmdbRawResponse }
  | { status: 'missing' }
  | { status: 'error'; message: string };

/**
 * Small client for OMDb (https://www.omdbapi.com). It is used only for data
 * TMDB does not provide (Rotten Tomatoes / Metacritic / IMDb scores, awards,
 * box office...). A missing key simply disables enrichment.
 */
export class OmdbClient {
  private readonly apiKey: string | null;
  private readonly baseUrl = 'https://www.omdbapi.com/';
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;

  constructor(apiKey = process.env.OMDB_API_KEY, config: OmdbConfig = CONFIG.omdb) {
    const trimmed = apiKey?.trim();
    this.apiKey = trimmed ? trimmed : null;
    this.timeoutMs = config.requestTimeoutMs;
    this.maxRetries = config.maxRetries;
    this.baseRetryDelayMs = config.baseRetryDelayMs;
  }

  public isEnabled(): boolean {
    return this.apiKey !== null;
  }

  public async lookup(imdbId: string): Promise<OmdbLookupResult> {
    if (!this.apiKey) {
      return { status: 'error', message: 'OMDB_API_KEY is not configured.' };
    }
    if (!/^tt\d+$/.test(imdbId)) {
      return { status: 'missing' };
    }

    const url = new URL(this.baseUrl);
    url.searchParams.set('apikey', this.apiKey);
    url.searchParams.set('i', imdbId);
    url.searchParams.set('plot', 'short');
    url.searchParams.set('r', 'json');

    let lastMessage = 'Unknown OMDb error.';

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) {
        await this.sleep(this.baseRetryDelayMs * Math.pow(2, attempt - 1));
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch(url.toString(), {
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });

        if (response.status === 401 || response.status === 403) {
          return { status: 'error', message: `OMDb rejected the API key (HTTP ${response.status}).` };
        }

        if (response.status === 429 || response.status >= 500) {
          lastMessage = `OMDb temporary failure (HTTP ${response.status}).`;
          continue;
        }

        if (!response.ok) {
          return { status: 'error', message: `OMDb request failed (HTTP ${response.status}).` };
        }

        const data = (await response.json()) as OmdbRawResponse;

        if (data.Response === 'True' && data.imdbID) {
          return { status: 'ok', data };
        }

        const error = (data.Error || '').toLowerCase();
        // Unknown IDs and titles OMDb simply does not have are permanent
        // misses: retrying them every run would waste the daily quota.
        if (error.includes('not found') || error.includes('incorrect imdb id')) {
          return { status: 'missing' };
        }

        lastMessage = data.Error || 'OMDb returned an unsuccessful response.';
        return { status: 'error', message: lastMessage };
      } catch (err) {
        lastMessage = err instanceof Error ? err.message : String(err);
      } finally {
        clearTimeout(timer);
      }
    }

    return { status: 'error', message: lastMessage };
  }

  private sleep(ms: number): Promise<void> {
    return ms <= 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms));
  }
}
