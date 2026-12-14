import { CONFIG } from '../config.js';
import { YoutubeChannelClient, YoutubeFeed } from '../client/YoutubeChannelClient.js';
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
  /** Full archive; optional so simple fakes keep working. */
  fetchAll?(channelId: string): Promise<YoutubeFeed>;
}

export interface YoutubeAnalysisJobOptions {
  dataDir: string;
  channels?: AnalysisChannelConfig[];
  now?: Date;
  dryRun?: boolean;
  log?: (message: string) => void;
  client?: AnalysisFeedClient;
}

export interface YoutubeAnalysisJobResult {
  index: AnalysisIndexFile;
  added: number;
  updated: number;
  failed: number;
  written: number;
}

interface MergeResult {
  videos: AnalysisVideo[];
  added: number;
  updated: number;
}

/**
 * Mirrors the configured YouTube channels into the data branch.
 *
 * Each channel is isolated: resolving or downloading one channel can fail
 * without touching the others, and the previous file is kept so a temporary
 * YouTube outage never removes already synced videos.
 */
export class YoutubeAnalysisJob {
  private readonly store: AnalysisStore;
  private readonly channels: AnalysisChannelConfig[];
  private readonly client: AnalysisFeedClient;
  private readonly now: Date;
  private readonly dryRun: boolean;
  private readonly log: (message: string) => void;

  constructor(options: YoutubeAnalysisJobOptions) {
    this.store = new AnalysisStore(options.dataDir);
    this.channels = options.channels ?? CONFIG.analysis.channels;
    this.log = options.log ?? ((message) => console.log(`[analysis] ${message}`));
    this.client = options.client ?? new YoutubeChannelClient({ log: this.log });
    this.now = options.now ?? new Date();
    this.dryRun = options.dryRun ?? false;
  }

  public async run(): Promise<YoutubeAnalysisJobResult> {
    const summaries: AnalysisChannelSummary[] = [];
    let added = 0;
    let updated = 0;
    let failed = 0;
    let written = 0;

    for (const config of this.channels) {
      const existing = this.store.readChannel(config.slug);

      if (this.dryRun) {
        this.log(`${config.slug}: dry run, ${existing?.videos.length ?? 0} stored video(s), no request sent.`);
        if (existing) summaries.push(toSummary(existing));
        continue;
      }

      try {
        const channelId = existing?.channel.id || (await this.client.resolveChannelId(config.url));
        const feed = this.client.fetchAll
          ? await this.client.fetchAll(channelId)
          : await this.client.fetchLatest(channelId);
        const merged = mergeVideos(existing?.videos ?? [], feed.videos);

        const file: AnalysisChannelFile = {
          generatedAt: this.now.toISOString(),
          channel: {
            id: feed.channelId || channelId,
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
            `(+${merged.added} new, ${merged.updated} updated).`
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
        `failed=${failed} written=${written} dryRun=${this.dryRun}`
    );

    return { index, added, updated, failed, written };
  }
}

export function mergeVideos(existing: AnalysisVideo[], incoming: AnalysisVideo[]): MergeResult {
  const byId = new Map<string, AnalysisVideo>();
  for (const video of existing) byId.set(video.id, video);

  let added = 0;
  let updated = 0;

  for (const video of incoming) {
    const previous = byId.get(video.id);
    if (!previous) {
      byId.set(video.id, video);
      added++;
      continue;
    }

    // Never lose facts we already stored (view count can be missing in a feed)
    // and never reset the original publish date.
    const next: AnalysisVideo = {
      ...previous,
      title: video.title || previous.title,
      description: video.description || previous.description,
      publishedAt: previous.publishedAt || video.publishedAt,
      thumbnail: video.thumbnail || previous.thumbnail,
      views: video.views ?? previous.views,
      link: video.link || previous.link
    };

    if (
      next.title !== previous.title ||
      next.description !== previous.description ||
      next.publishedAt !== previous.publishedAt ||
      next.thumbnail !== previous.thumbnail ||
      next.views !== previous.views ||
      next.link !== previous.link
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
