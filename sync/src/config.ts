import type { AnalysisChannelConfig } from './types.js';

export interface SyncConfig {
  schemaVersion: number;
  yearsPast: number;
  yearsFuture: number;
  maxCacheAgeDays: number;
  retentionOutOfWindowDays: number;
  refreshBudgetPerRun: number;
  concurrencyLimit: number;
  requestTimeoutMs: number;
  maxRetries: number;
  baseRetryDelayMs: number;
  configuredRegions: string[];
  titleSchemaVersion: number;
  tmdbApiBaseUrl: string;
  minPopularity: number;
  minVoteCountPast: number;
  minMovieRuntimeMinutes: number;
  maxPagesPerSlice: number;
  trailerStats: TrailerStatsConfig;
  omdb: OmdbConfig;
  analysis: AnalysisConfig;
}

export interface AnalysisConfig {
  /** YouTube channels mirrored into `analysis/<slug>.json` on the data branch. */
  channels: AnalysisChannelConfig[];
  /**
   * Maximum API pages read per channel (50 videos per page). Only used when
   * `YOUTUBE_API_KEY` is configured; the RSS feed has a fixed ~15 entry limit.
   */
  maxPages: number;
  requestTimeoutMs: number;
  maxRetries: number;
  baseRetryDelayMs: number;
}

export interface OmdbConfig {
  /** How long a successful or "not found" OMDb lookup is trusted. */
  ttlDays: number;
  /** Maximum OMDb lookups per sync run (the free key allows ~1000/day). */
  budgetPerRun: number;
  requestTimeoutMs: number;
  maxRetries: number;
  baseRetryDelayMs: number;
  /** Minimum delay between two OMDb requests (free keys are rate limited). */
  minRequestIntervalMs: number;
  /** Abort the enrichment early when this many requests fail in a row. */
  maxConsecutiveFailures: number;
}

export interface TrailerStatsConfig {
  /** Number of Jalali months (current month included) covered by the stats job. */
  windowMonths: number;
  /** Do not re-fetch the same YouTube video more often than this. */
  ttlHours: number;
  /** Parallel requests to the third-party stats API. */
  concurrency: number;
  /** Minimum delay between two stats requests (global pacing). */
  minRequestIntervalMs: number;
  requestTimeoutMs: number;
  maxRetries: number;
  baseRetryDelayMs: number;
  /** Stop the run gracefully after this many rate-limit responses in a row. */
  maxConsecutiveRateLimits: number;
  /** Soft time budget for the whole stats run. */
  maxRunMs: number;
}

export const CONFIG: SyncConfig = {
  schemaVersion: 1,
  yearsPast: 1,
  yearsFuture: 2,
  maxCacheAgeDays: 90,
  retentionOutOfWindowDays: 150,
  refreshBudgetPerRun: 200,
  concurrencyLimit: 12,
  requestTimeoutMs: 15000,
  maxRetries: 4,
  baseRetryDelayMs: 600,
  configuredRegions: ['US', 'GB', 'CN', 'AE'],
  // Bump to force every stored title to be re-fetched (e.g. after fixing normalization).
  // v3: adds `popularity`, richer `videos` and `primaryTrailer`.
  // v5: stores the full cast list instead of the first 10 billing entries.
  titleSchemaVersion: 5,
  tmdbApiBaseUrl: 'https://api.themoviedb.org/3',
  minPopularity: 1.0,
  minVoteCountPast: 5,
  minMovieRuntimeMinutes: 40,
  maxPagesPerSlice: 15,
  trailerStats: {
    windowMonths: 3,
    ttlHours: 12,
    concurrency: 3,
    minRequestIntervalMs: 300,
    requestTimeoutMs: 10000,
    maxRetries: 2,
    baseRetryDelayMs: 2000,
    maxConsecutiveRateLimits: 5,
    maxRunMs: 10 * 60 * 1000
  },
  omdb: {
    ttlDays: 7,
    // The free key allows ~1000 requests per day. Keep a safety margin for
    // manual runs and retries; the remaining titles are picked up next run.
    budgetPerRun: 400,
    requestTimeoutMs: 10000,
    maxRetries: 2,
    baseRetryDelayMs: 1500,
    minRequestIntervalMs: 250,
    maxConsecutiveFailures: 10
  },
  analysis: {
    channels: [
      {
        slug: 'filmbaz',
        handle: '@Filmbaz',
        url: 'https://www.youtube.com/@Filmbaz',
        fallbackTitle: 'Filmbaz'
      }
    ],
    requestTimeoutMs: 20000,
    maxRetries: 2,
    baseRetryDelayMs: 2000,
    // 40 pages = 2000 uploads, far beyond any channel we mirror. The free
    // YouTube quota (10,000 units/day) allows ~100 such pages.
    maxPages: 40
  }
};
