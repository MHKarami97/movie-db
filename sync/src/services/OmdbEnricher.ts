import { CONFIG, OmdbConfig } from '../config.js';
import { OmdbClient, OmdbRawResponse } from '../client/OmdbClient.js';
import { OmdbData, TitleDetail } from '../types.js';

export interface OmdbEnrichResult {
  enabled: boolean;
  /** Titles with an IMDb id whose stored OMDb data was missing or stale. */
  eligible: number;
  attempted: number;
  enriched: number;
  missing: number;
  failed: number;
  /** Eligible titles not attempted because of the per-run budget. */
  skipped: number;
  stoppedEarly: boolean;
}

function clean(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || /^n\/a$/i.test(trimmed)) return undefined;
  return trimmed;
}

function parseNumber(value?: string): number | undefined {
  const cleaned = clean(value);
  if (!cleaned) return undefined;
  const parsed = Number.parseFloat(cleaned.replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseInteger(value?: string): number | undefined {
  const parsed = parseNumber(value);
  return parsed === undefined ? undefined : Math.round(parsed);
}

function splitList(value?: string): string[] {
  const cleaned = clean(value);
  if (!cleaned) return [];
  return cleaned
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export class OmdbEnricher {
  constructor(
    private readonly client: OmdbClient,
    private readonly options: OmdbConfig = CONFIG.omdb,
    private readonly now: number = Date.now()
  ) {}

  public static toOmdbData(raw: OmdbRawResponse, fetchedAt = Date.now()): OmdbData {
    const rt = (raw.Ratings || []).find((rating) =>
      (rating.Source || '').toLowerCase().includes('rotten tomatoes')
    );

    return {
      imdbId: raw.imdbID || '',
      rated: clean(raw.Rated),
      released: clean(raw.Released),
      runtimeMinutes: raw.Runtime ? parseInteger(raw.Runtime.match(/(\d+)\s*min/i)?.[1]) : undefined,
      genres: splitList(raw.Genre),
      director: clean(raw.Director),
      writers: splitList(raw.Writer),
      actors: splitList(raw.Actors),
      plot: clean(raw.Plot),
      awards: clean(raw.Awards),
      imdbRating: parseNumber(raw.imdbRating),
      imdbVotes: parseInteger(raw.imdbVotes),
      rtScore: rt ? parseNumber(rt.Value?.replace('%', '')) : undefined,
      metascore: parseNumber(raw.Metascore),
      boxOffice: clean(raw.BoxOffice),
      production: clean(raw.Production),
      year: clean(raw.Year),
      language: clean(raw.Language),
      country: clean(raw.Country),
      poster: clean(raw.Poster),
      website: clean(raw.Website),
      dvd: clean(raw.DVD),
      totalSeasons: clean(raw.totalSeasons),
      fetchedAt
    };
  }

  public async enrich(titles: TitleDetail[]): Promise<{
    result: OmdbEnrichResult;
    changed: TitleDetail[];
  }> {
    const result: OmdbEnrichResult = {
      enabled: this.client.isEnabled(),
      eligible: 0,
      attempted: 0,
      enriched: 0,
      missing: 0,
      failed: 0,
      skipped: 0,
      stoppedEarly: false
    };

    if (!this.client.isEnabled()) {
      return { result, changed: [] };
    }

    const ttlMs = this.options.ttlDays * 86400 * 1000;
    const candidates = titles
      .filter((title) => Boolean(title.externalIds?.imdbId))
      .filter((title) => !title.omdbCheckedAt || this.now - title.omdbCheckedAt > ttlMs)
      .sort((a, b) => {
        // Oldest lookup first so every title eventually gets a chance even
        // when the per-run budget is smaller than the catalog.
        const age = (a.omdbCheckedAt ?? 0) - (b.omdbCheckedAt ?? 0);
        if (age !== 0) return age;
        return (b.popularity ?? 0) - (a.popularity ?? 0);
      });

    result.eligible = candidates.length;
    const budget = Math.max(0, Math.min(this.options.budgetPerRun, candidates.length));
    const queue = candidates.slice(0, budget);
    result.skipped = candidates.length - queue.length;

    const changed: TitleDetail[] = [];
    let consecutiveFailures = 0;

    for (let index = 0; index < queue.length; index++) {
      const title = queue[index];
      const imdbId = title.externalIds?.imdbId;
      if (!imdbId) continue;

      if (index > 0 && this.options.minRequestIntervalMs > 0) {
        await this.sleep(this.options.minRequestIntervalMs);
      }

      result.attempted++;
      const lookup = await this.client.lookup(imdbId);

      if (lookup.status === 'ok') {
        title.omdb = OmdbEnricher.toOmdbData(lookup.data, this.now);
        title.omdbCheckedAt = this.now;
        result.enriched++;
        changed.push(title);
        consecutiveFailures = 0;
        continue;
      }

      if (lookup.status === 'missing') {
        // Remember the negative result so we do not spend quota on the same
        // id every run. `null` means "checked, nothing found".
        title.omdb = null;
        title.omdbCheckedAt = this.now;
        result.missing++;
        changed.push(title);
        consecutiveFailures = 0;
        continue;
      }

      result.failed++;
      consecutiveFailures++;
      if (consecutiveFailures >= this.options.maxConsecutiveFailures) {
        result.stoppedEarly = true;
        break;
      }
    }

    return { result, changed };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
