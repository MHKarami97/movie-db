import { CONFIG } from '../config.js';
import { YoutubeChannelClient, YoutubeFeed } from '../client/YoutubeChannelClient.js';
import { YoutubeStatsClient } from '../client/YoutubeStatsClient.js';
import {
  AnalysisChannelConfig,
  AnalysisChannelFile,
  AnalysisChannelSummary,
  AnalysisIndexFile,
  AnalysisVideo
} from '../types.js';
import { AnalysisStore } from '../storage/AnalysisStore.js';

/** The subset of the client the job needs; lets tests inject a fake. */
export interface AnalysisFeedClient {
  resolveChannelId(channelUrl: string): Promise<string>;
  fetchLatest(channelId: string): Promise<YoutubeFeed>;
  /** Full archive straight from YouTube; optional so simple fakes keep working. */
  fetchArchive?(channelUrl: string): Promise<YoutubeFeed>;
  /** Lengths for specific videos; optional so simple fakes keep working. */
  fetchDurations?(ids: string[]): Promise<Map<string, number | null>>;
}

/** The subset of the stats client the job needs; lets tests inject a fake. */
export interface AnalysisStatsClient {
  fetch(videoId: string): Promise<{ views: number; likes: number; dislikes: number }>;
  isCircuitOpen?(): boolean;
}

export interface YoutubeAnalysisJobOptions {
  dataDir: string;
  channels?: AnalysisChannelConfig[];
  now?: Date;
  dryRun?: boolean;
  log?: (message: string) => void;
  client?: AnalysisFeedClient;
  statsClient?: AnalysisStatsClient;
  statsTtlHours?: number;
  statsBudgetPerRun?: number;
  statsMaxRunMs?: number;
  durationBudgetPerRun?: number;
}

export interface YoutubeAnalysisJobResult {
  index: AnalysisIndexFile;
  added: number;
  updated: number;
  failed: number;
  written: number;
  statsFetched: number;
  durationsFetched: number;
}

interface MergeResult {
  videos: AnalysisVideo[];
  added: number;
  updated: number;
}

/**
 * Mirrors the configured YouTube channels into the data branch.
 *
 * The first run of a channel reads its whole uploads list from YouTube through
 * `yt-dlp`; later runs only read the ~15 latest feed entries and append the
 * genuinely new ones. View/like/dislike counts come from the third-party
 * Return YouTube Dislike API in a separate, budgeted pass. Video lengths come
 * from yt-dlp in another bounded pass, because the feed does not report them.
 *
 * Each channel is isolated: resolving or downloading one channel can fail
 * without touching the others, and the previous file is kept so a temporary
 * YouTube outage never removes already synced videos.
 */
export class YoutubeAnalysisJob {
  private readonly store: AnalysisStore;
  private readonly channels: AnalysisChannelConfig[];
  private readonly client: AnalysisFeedClient;
  private readonly statsClient: AnalysisStatsClient | null;
  private readonly statsTtlHours: number;
  private readonly statsBudgetPerRun: number;
  private readonly statsMaxRunMs: number;
  private readonly durationBudgetPerRun: number;
  private readonly now: Date;
  private readonly dryRun: boolean;
  private readonly log: (message: string) => void;

  constructor(options: YoutubeAnalysisJobOptions) {
    this.store = new AnalysisStore(options.dataDir);
    this.channels = options.channels ?? CONFIG.analysis.channels;
    this.log = options.log ?? ((message) => console.log(`[analysis] ${message}`));
    this.client = options.client ?? new YoutubeChannelClient({ log: this.log });
    this.statsClient =
      options.statsClient ??
      new YoutubeStatsClient({
        concurrency: CONFIG.analysis.stats.concurrency,
        minIntervalMs: CONFIG.analysis.stats.minRequestIntervalMs,
        timeoutMs: CONFIG.analysis.stats.requestTimeoutMs,
        maxRetries: CONFIG.analysis.stats.maxRetries,
        baseRetryDelayMs: CONFIG.analysis.stats.baseRetryDelayMs,
        maxConsecutiveRateLimits: CONFIG.analysis.stats.maxConsecutiveRateLimits
      });
    this.statsTtlHours = options.statsTtlHours ?? CONFIG.analysis.stats.ttlHours;
    this.statsBudgetPerRun = options.statsBudgetPerRun ?? CONFIG.analysis.stats.budgetPerRun;
    this.statsMaxRunMs = options.statsMaxRunMs ?? CONFIG.analysis.stats.maxRunMs;
    this.durationBudgetPerRun = options.durationBudgetPerRun ?? CONFIG.analysis.durationBudgetPerRun;
    this.now = options.now ?? new Date();
    this.dryRun = options.dryRun ?? false;
  }

  public async run(): Promise<YoutubeAnalysisJobResult> {
    const summaries: AnalysisChannelSummary[] = [];
    let added = 0;
    let updated = 0;
    let failed = 0;
    let written = 0;
    let statsFetched = 0;
    let durationsFetched = 0;
    let statsBudgetLeft = this.statsBudgetPerRun;

    for (const config of this.channels) {
      const existing = this.store.readChannel(config.slug);

      if (this.dryRun) {
        this.log(`${config.slug}: dry run, ${existing?.videos.length ?? 0} stored video(s), no request sent.`);
        if (existing) summaries.push(toSummary(existing));
        continue;
      }

      try {
        const storedChannelId = existing?.channel.id || '';

        // The full archive is only read once; afterwards the cheap RSS feed is
        // enough to pick up new uploads.
        let feed: YoutubeFeed;
        if (!existing && this.client.fetchArchive) {
          feed = await this.client.fetchArchive(config.url);
        } else {
          const resolvedId = storedChannelId || (await this.client.resolveChannelId(config.url));
          feed = await this.client.fetchLatest(resolvedId);
        }

        const channelId =
          feed.channelId || storedChannelId || (await this.client.resolveChannelId(config.url));

        const merged = mergeVideos(existing?.videos ?? [], feed.videos);

        const durations = await this.refreshDurations(merged.videos, this.durationBudgetPerRun);
        durationsFetched += durations;

        const fetched = await this.refreshStats(merged.videos, statsBudgetLeft);
        statsFetched += fetched;
        statsBudgetLeft -= fetched;

        const file: AnalysisChannelFile = {
          generatedAt: this.now.toISOString(),
          channel: {
            id: channelId,
            slug: config.slug,
            title: feed.channelTitle || existing?.channel.title || config.fallbackTitle,
            handle: config.handle,
            url: config.url
          },
          videos: merged.videos
        };

        if (this.store.writeChannel(config.slug, file)) written++;
        summaries.push(toSummary(file));
        added += merged.added;
        updated += merged.updated;

        this.log(
          `${config.slug}: ${merged.videos.length} video(s) stored ` +
            `(+${merged.added} new, ${merged.updated} updated, ${durations} durations, ${fetched} stats).`
        );
      } catch (err) {
        failed++;
        const message = err instanceof Error ? err.message : String(err);
        this.log(`${config.slug}: sync failed, keeping the previous data. ${message}`);
        if (existing) summaries.push(toSummary(existing));
      }
    }

    const index: AnalysisIndexFile = {
      generatedAt: this.now.toISOString(),
      channels: summaries
    };

    if (!this.dryRun && this.store.writeIndex(index)) written++;

    this.log(
      `Done. channels=${summaries.length} added=${added} updated=${updated} ` +
        `durations=${durationsFetched} stats=${statsFetched} failed=${failed} written=${written} dryRun=${this.dryRun}`
    );

    return { index, added, updated, failed, written, statsFetched, durationsFetched };
  }

  /**
   * Fills the length of videos that do not have one yet. The RSS feed never
   * reports it, so new uploads rely on this pass. It is bounded per run and a
   * failure only leaves `null` behind, which is retried next run.
   */
  private async refreshDurations(videos: AnalysisVideo[], budget: number): Promise<number> {
    if (!this.client.fetchDurations || budget <= 0) return 0;

    const targets = videos.filter((video) => video.duration == null).slice(0, budget);
    if (targets.length === 0) return 0;

    try {
      const durations = await this.client.fetchDurations(targets.map((video) => video.id));
      let filled = 0;
      for (const video of targets) {
        const seconds = durations.get(video.id);
        if (typeof seconds === 'number' && seconds > 0) {
          video.duration = seconds;
          filled++;
        }
      }
      return filled;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.log(`duration backfill failed: ${message}`);
      return 0;
    }
  }

  /**
   * Fetches view/like/dislike counts for the videos whose stats are missing or
   * older than the TTL. A failure only leaves the previous numbers in place;
   * it never fails the channel sync.
   */
  private async refreshStats(videos: AnalysisVideo[], budget: number): Promise<number> {
    if (!this.statsClient || budget <= 0) return 0;

    const nowMs = this.now.getTime();
    const ttlMs = this.statsTtlHours * 60 * 60 * 1000;
    const targets = videos
      .filter((video) => !video.statsAt || nowMs - video.statsAt >= ttlMs)
      .slice(0, budget);

    const startedAt = Date.now();
    let fetched = 0;

    for (const video of targets) {
      if (this.statsClient.isCircuitOpen?.()) {
        this.log('stats: circuit open, stopping the stats pass early.');
        break;
      }
      if (Date.now() - startedAt > this.statsMaxRunMs) {
        this.log('stats: time budget reached, stopping the stats pass early.');
        break;
      }

      try {
        const stats = await this.statsClient.fetch(video.id);
        video.views = stats.views;
        video.likes = stats.likes;
        video.dislikes = stats.dislikes;
        video.statsAt = nowMs;
        fetched++;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.log(`stats unavailable for ${video.id}: ${message}`);
      }
    }

    return fetched;
  }
}

export function mergeVideos(existing: AnalysisVideo[], incoming: AnalysisVideo[]): MergeResult {
  const byId = new Map<string, AnalysisVideo>();
  // Sanitise stored rows so fields we no longer keep (e.g. the old
  // `description`) disappear from the data branch on the next write.
  for (const video of existing) byId.set(video.id, sanitizeVideo(video));

  let added = 0;
  let updated = 0;

  for (const video of incoming) {
    const previous = byId.get(video.id);
    if (!previous) {
      byId.set(video.id, video);
      added++;
      continue;
    }

    // Never lose facts we already stored and never reset the original publish
    // date. Stats are owned by the stats pass, so they are always carried over.
    const duration =
      typeof video.duration === 'number' && video.duration > 0 ? video.duration : previous.duration;
    const next: AnalysisVideo = {
      ...previous,
      title: video.title || previous.title,
      publishedAt: previous.publishedAt || video.publishedAt,
      thumbnail: video.thumbnail || previous.thumbnail,
      link: video.link || previous.link,
      duration
    };

    if (
      next.title !== previous.title ||
      next.publishedAt !== previous.publishedAt ||
      next.thumbnail !== previous.thumbnail ||
      next.link !== previous.link ||
      next.duration !== previous.duration
    ) {
      byId.set(video.id, next);
      updated++;
    }
  }

  const videos = Array.from(byId.values()).sort((a, b) => {
    const byDate = b.publishedAt.localeCompare(a.publishedAt);
    return byDate !== 0 ? byDate : b.id.localeCompare(a.id);
  });

  return { videos, added, updated };
}

/** Rebuilds a stored row with exactly the fields the current schema keeps. */
function sanitizeVideo(video: AnalysisVideo): AnalysisVideo {
  return {
    id: video.id,
    title: video.title,
    publishedAt: video.publishedAt ?? '',
    thumbnail: video.thumbnail ?? '',
    link: video.link ?? '',
    duration: typeof video.duration === 'number' && video.duration > 0 ? video.duration : null,
    views: typeof video.views === 'number' ? video.views : null,
    likes: typeof video.likes === 'number' ? video.likes : null,
    dislikes: typeof video.dislikes === 'number' ? video.dislikes : null,
    statsAt: typeof video.statsAt === 'number' ? video.statsAt : 0
  };
}

function toSummary(file: AnalysisChannelFile): AnalysisChannelSummary {
  return {
    slug: file.channel.slug,
    title: file.channel.title,
    handle: file.channel.handle,
    url: file.channel.url,
    channelId: file.channel.id,
    videoCount: file.videos.length,
    lastVideoAt: file.videos[0]?.publishedAt || null
  };
}
