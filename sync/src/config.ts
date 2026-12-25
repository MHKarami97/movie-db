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
   * `yt-dlp` executable used to read a channel's full video list from YouTube
   * the first time it is mirrored. No YouTube API key is involved. Override
   * with the `YTDLP_PATH` environment variable.
   */
  ytDlpPath: string;
  /** Soft timeout for the whole archive extraction. */
  archiveTimeoutMs: number;
  /**
   * Videos whose length is unknown (the RSS feed never carries it) are
   * backfilled with yt-dlp; this caps the batch per run.
   */
  durationBudgetPerRun: number;
  /** Soft timeout for one duration backfill batch. */
  durationTimeoutMs: number;
  requestTimeoutMs: number;
  maxRetries: number;
  baseRetryDelayMs: number;
  stats: AnalysisStatsConfig;
}

export interface AnalysisStatsConfig {
  /** A video's view/like numbers are refreshed at most this often. */
  ttlHours: number;
  /** Maximum stats lookups per run; the third-party API has no SLA. */
  budgetPerRun: number;
  concurrency: number;
  minRequestIntervalMs: number;
  requestTimeoutMs: number;
  maxRetries: number;
  baseRetryDelayMs: number;
  maxConsecutiveRateLimits: number;
  /** Soft time budget for the stats pass of one run. */
  maxRunMs: number;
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
      },
      {
        slug: 'nevermissapoint',
        handle: '@nevermissapoint',
        url: 'https://www.youtube.com/@nevermissapoint',
        fallbackTitle: 'nevermissapoint'
      },
      {
        slug: 'ehsanmansoori',
        handle: '@ehsanmansoori',
        url: 'https://www.youtube.com/@ehsanmansoori',
        fallbackTitle: 'ehsanmansoori'
      },
      {
        slug: 'amoo_shahrooz',
        handle: '@amoo_shahrooz',
        url: 'https://www.youtube.com/@amoo_shahrooz',
        fallbackTitle: 'amoo_shahrooz'
      },
      {
        slug: 'tarfand',
        handle: '@tarfand',
        url: 'https://www.youtube.com/@tarfand',
        fallbackTitle: 'tarfand'
      },
      {
        slug: 'parsanvid',
        handle: '@parsanvid',
        url: 'https://www.youtube.com/@parsanvid',
        fallbackTitle: 'parsanvid'
      },
      {
        slug: 'animotionartz',
        handle: '@animotionartz',
        url: 'https://www.youtube.com/@animotionartz',
        fallbackTitle: 'animotionartz'
      },
      {
        slug: 'televikacom',
        handle: '@televikacom',
        url: 'https://www.youtube.com/@televikacom',
        fallbackTitle: 'televikacom'
      },
      {
        slug: 'netfilmachannel',
        handle: '@netfilmachannel',
        url: 'https://www.youtube.com/@netfilmachannel',
        fallbackTitle: 'netfilmachannel'
      },
      {
        slug: 'shahrefarangs',
        handle: '@shahrefarangs',
        url: 'https://www.youtube.com/@shahrefarangs',
        fallbackTitle: 'shahrefarangs'
      },
      {
        slug: 'toppersianmovies',
        handle: '@toppersianmovies',
        url: 'https://www.youtube.com/@toppersianmovies',
        fallbackTitle: 'toppersianmovies'
      }
    ],
    // yt-dlp reads the channel's /videos tab straight from YouTube, so the
    // full archive needs no API key and no third-party instance. It is only
    // required the first time a channel is mirrored; afterwards the RSS feed
    // supplies the latest uploads.
    ytDlpPath: 'yt-dlp',
    archiveTimeoutMs: 10 * 60 * 1000,
    // The RSS feed only reports title/date, so new videos get their length
    // from yt-dlp. A small batch per run keeps the extra work bounded.
    durationBudgetPerRun: 25,
    durationTimeoutMs: 5 * 60 * 1000,
    requestTimeoutMs: 20000,
    maxRetries: 2,
    baseRetryDelayMs: 2000,
    stats: {
      // Refresh weekly: view and like counts move slowly, and the job runs
      // every 12 hours, so a short TTL would re-fetch thousands of videos.
      ttlHours: 168,
      budgetPerRun: 200,
      concurrency: 3,
      minRequestIntervalMs: 300,
      requestTimeoutMs: 10000,
      maxRetries: 2,
      baseRetryDelayMs: 2000,
      maxConsecutiveRateLimits: 5,
      maxRunMs: 8 * 60 * 1000
    }
  }
};
