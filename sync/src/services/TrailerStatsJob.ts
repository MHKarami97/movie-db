import { CONFIG } from '../config.js';
import { RateLimitError, YoutubeStatsClient } from '../client/YoutubeStatsClient.js';
import { JsonStore } from '../storage/JsonStore.js';
import { StatsStore } from '../storage/StatsStore.js';
import { PrimaryTrailer, TitleDetail, TrailerStatsEntry, TrailerStatsFile } from '../types.js';
import { StatsWindowCalculator, StatsWindow } from './StatsWindowCalculator.js';
import { TrailerSelector } from './TrailerSelector.js';

export interface TrailerStatsJobOptions {
  dataDir: string;
  now?: Date;
  dryRun?: boolean;
  windowMonths?: number;
  ttlHours?: number;
  log?: (message: string) => void;
}

export interface TrailerStatsJobResult {
  file: TrailerStatsFile;
  written: boolean;
  fetched: number;
  kept: number;
  skipped: number;
  failed: number;
  circuitOpen: boolean;
}

interface Target {
  key: string;
  type: 'movie' | 'tv';
  id: number;
  title: string;
}

interface PendingFetch {
  target: Target;
  trailer: PrimaryTrailer;
  existing?: TrailerStatsEntry;
}

/**
 * Collects trailer statistics for titles that are on the calendar within the
 * current + next Jalali months.
 *
 * The job is deliberately independent from the TMDB sync: it only reads files
 * written by the sync and writes a single `stats/trailers.json`. A failure here
 * never prevents the catalog sync from being published, and vice versa.
 */
export class TrailerStatsJob {
  private readonly jsonStore: JsonStore;
  private readonly statsStore: StatsStore;
  private readonly client: YoutubeStatsClient;
  private readonly now: Date;
  private readonly dryRun: boolean;
  private readonly windowMonths: number;
  private readonly ttlMs: number;
  private readonly log: (message: string) => void;

  constructor(options: TrailerStatsJobOptions, client?: YoutubeStatsClient) {
    this.jsonStore = new JsonStore(options.dataDir);
    this.statsStore = new StatsStore(options.dataDir);
    this.client = client ?? new YoutubeStatsClient();
    this.now = options.now ?? new Date();
    this.dryRun = options.dryRun ?? false;
    this.windowMonths = options.windowMonths ?? CONFIG.trailerStats.windowMonths;
    this.ttlMs = (options.ttlHours ?? CONFIG.trailerStats.ttlHours) * 3600 * 1000;
    this.log = options.log ?? ((message) => console.log(`[trailer-stats] ${message}`));
  }

  public async run(): Promise<TrailerStatsJobResult> {
    const startedAt = Date.now();
    const window = StatsWindowCalculator.forMonths(this.now, this.windowMonths);
    this.log(
      `Window ${window.start} .. ${window.end} ` +
        `(Jalali ${window.jalali.jy}/${String(window.jalali.jm).padStart(2, '0')} + ${this.windowMonths - 1} month(s))`
    );

    const targets = this.collectTargets(window);
    this.log(`Calendar titles in window: ${targets.length}`);

    const previous = this.statsStore.read();
    const previousEntries = previous?.entries ?? {};
    const entries: Record<string, TrailerStatsEntry> = {};

    const pending: PendingFetch[] = [];
    let kept = 0;
    let skipped = 0;
    let noTrailer = 0;

    for (const target of targets) {
      const detail = this.jsonStore.readTitleDetail(target.type, target.id);
      const existing = previousEntries[target.key];

      if (!detail) {
        if (existing) {
          // The title file is temporarily missing (e.g. a partial sync); keep
          // the last known values instead of dropping the row.
          entries[target.key] = existing;
          kept++;
        } else {
          skipped++;
        }
        continue;
      }

      const trailer = this.resolveTrailer(detail, existing);
      if (!trailer) {
        noTrailer++;
        continue;
      }

      const freshEnough =
        existing &&
        existing.key === trailer.key &&
        this.now.getTime() - existing.statsAt < this.ttlMs;

      if (freshEnough) {
        entries[target.key] = existing;
        kept++;
        continue;
      }

      pending.push({ target, trailer, existing });
      // Keep the previous row as a fallback: if this run aborts early (rate
      // limit, time budget) or the request fails, old stats must survive.
      if (existing) entries[target.key] = existing;
    }

    this.log(
      `Fresh entries kept: ${kept} | to fetch: ${pending.length} | ` +
        `without trailer: ${noTrailer} | missing title: ${skipped}`
    );

    let fetched = 0;
    let failed = 0;
    let circuitOpen = false;
    let budgetExceeded = false;

    const runOne = async (item: PendingFetch): Promise<void> => {
      if (this.client.isCircuitOpen()) {
        circuitOpen = true;
        return;
      }
      if (Date.now() - startedAt > CONFIG.trailerStats.maxRunMs) {
        budgetExceeded = true;
        return;
      }

      try {
        const response = await this.client.fetch(item.trailer.key);
        const sameTrailer = item.existing?.key === item.trailer.key;

        entries[item.target.key] = {
          key: item.trailer.key,
          name: item.trailer.name,
          language: item.trailer.language,
          publishedAt: item.trailer.publishedAt,
          // Views/likes only grow. Taking the max protects against a temporary
          // regression on the API side.
          views: sameTrailer ? Math.max(item.existing!.views, response.views) : response.views,
          likes: sameTrailer ? Math.max(item.existing!.likes, response.likes) : response.likes,
          dislikes: response.dislikes,
          rating: response.rating,
          deleted: response.deleted,
          statsAt: this.now.getTime(),
          failures: 0
        };
        fetched++;
      } catch (err) {
        if (err instanceof RateLimitError) circuitOpen = this.client.isCircuitOpen();
        failed++;
        const message = err instanceof Error ? err.message : String(err);
        this.log(`Failed ${item.target.type}/${item.target.id} (${item.trailer.key}): ${message}`);

        if (item.existing) {
          entries[item.target.key] = {
            ...item.existing,
            failures: (item.existing.failures ?? 0) + 1
          };
        }
      }
    };

    if (!this.dryRun && pending.length > 0) {
      await mapWithConcurrency(pending, CONFIG.trailerStats.concurrency, runOne);
    }

    if (budgetExceeded) this.log('Time budget reached; remaining trailers were skipped.');
    if (circuitOpen) this.log('Rate limit circuit opened; remaining trailers were skipped.');

    const file: TrailerStatsFile = {
      generatedAt: this.now.toISOString(),
      window: { start: window.start, end: window.end },
      counts: {
        attempted: this.dryRun ? 0 : pending.length,
        succeeded: fetched,
        failed,
        skipped: kept + skipped + noTrailer + Math.max(0, pending.length - fetched - failed)
      },
      entries: sortEntries(entries)
    };

    this.log(
      `Done. entries=${Object.keys(file.entries).length} fetched=${fetched} failed=${failed} ` +
        `kept=${kept} dryRun=${this.dryRun}`
    );

    if (this.dryRun) {
      return { file, written: false, fetched, kept, skipped, failed, circuitOpen };
    }

    const written = this.statsStore.write(file);
    return { file, written, fetched, kept, skipped, failed, circuitOpen };
  }

  private collectTargets(window: StatsWindow): Target[] {
    const months = monthsInRange(window.start, window.end);
    const targets = new Map<string, Target>();

    for (const month of months) {
      for (const item of this.jsonStore.readCalendarMonth(month)) {
        const key = `${item.type}-${item.id}`;
        if (targets.has(key)) continue;
        targets.set(key, {
          key,
          type: item.type,
          id: item.id,
          title: item.title || item.originalTitle
        });
      }
    }

    return Array.from(targets.values());
  }

  private resolveTrailer(detail: TitleDetail, existing?: TrailerStatsEntry): PrimaryTrailer | null {
    const videos = detail.videos ?? [];
    const byKey = (key: string): PrimaryTrailer | null => {
      const video = videos.find((v) => v.key === key);
      if (!video) return null;
      return {
        key: video.key,
        name: video.name,
        type: video.type,
        official: video.official,
        language: video.language,
        size: video.size,
        publishedAt: video.publishedAt
      };
    };

    // Stickiness: never silently switch the trailer a stats row belongs to.
    if (existing) {
      const sticky = byKey(existing.key);
      if (sticky) return sticky;
    }

    if (detail.primaryTrailer) {
      const primary = byKey(detail.primaryTrailer.key);
      if (primary) return primary;
    }

    const originalLanguage = detail.languages?.[0]?.code;
    return TrailerSelector.select(videos, originalLanguage);
  }
}

function monthsInRange(startIso: string, endIso: string): string[] {
  const months: string[] = [];
  const cursor = new Date(`${startIso}T00:00:00.000Z`);
  const end = Date.parse(`${endIso}T00:00:00.000Z`);

  while (Number.isFinite(cursor.getTime()) && cursor.getTime() <= end) {
    months.push(
      `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`
    );
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return months;
}

async function mapWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let index = 0;
  const runners = Array.from({ length: Math.min(Math.max(1, concurrency), items.length) }, async () => {
    while (true) {
      const current = index++;
      if (current >= items.length) return;
      await worker(items[current]);
    }
  });

  await Promise.all(runners);
}

function sortEntries(entries: Record<string, TrailerStatsEntry>): Record<string, TrailerStatsEntry> {
  const sorted: Record<string, TrailerStatsEntry> = {};
  for (const key of Object.keys(entries).sort()) {
    sorted[key] = entries[key];
  }
  return sorted;
}
