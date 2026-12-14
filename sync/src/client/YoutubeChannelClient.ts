import { CONFIG } from '../config.js';
import { AnalysisVideo } from '../types.js';

export interface YoutubeFeed {
  channelId: string;
  channelTitle: string;
  videos: AnalysisVideo[];
}

const USER_AGENT =
  'Mozilla/5.0 (compatible; movie-db-analysis-sync/1.0; +https://github.com/mhkarami97/movie-db)';

const API_BASE = 'https://www.googleapis.com/youtube/v3';

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Reads a public YouTube channel.
 *
 * Two sources are supported:
 *  - the public feed (RSS/Atom) needs no key but only exposes the latest ~15
 *    uploads, so it can never build a full archive;
 *  - the Data API v3 (`YOUTUBE_API_KEY`) can page through the whole uploads
 *    playlist, which is what `fetchAll` uses when a key is configured.
 *
 * The channel page is used once to resolve the `@handle` to a channel id.
 * Uploads are appended to our own list and older rows are kept forever, so
 * nothing already synced is lost when it falls out of the feed.
 */
export class YoutubeChannelClient {
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;
  private readonly apiKey: string;
  private readonly maxPages: number;
  private readonly log: (message: string) => void;

  constructor(options?: {
    fetchImpl?: FetchLike;
    timeoutMs?: number;
    maxRetries?: number;
    baseRetryDelayMs?: number;
    apiKey?: string;
    maxPages?: number;
    log?: (message: string) => void;
  }) {
    this.fetchImpl = options?.fetchImpl ?? fetch;
    this.timeoutMs = options?.timeoutMs ?? CONFIG.analysis.requestTimeoutMs;
    this.maxRetries = options?.maxRetries ?? CONFIG.analysis.maxRetries;
    this.baseRetryDelayMs = options?.baseRetryDelayMs ?? CONFIG.analysis.baseRetryDelayMs;
    this.apiKey = (options?.apiKey ?? process.env.YOUTUBE_API_KEY ?? '').trim();
    this.maxPages = options?.maxPages ?? CONFIG.analysis.maxPages;
    this.log = options?.log ?? (() => undefined);
  }

  public async resolveChannelId(channelUrl: string): Promise<string> {
    const html = await this.requestText(channelUrl, 'text/html');
    const id = resolveChannelIdFromHtml(html);
    if (!id) {
      throw new Error(`Could not resolve a channel id from ${channelUrl}`);
    }
    return id;
  }

  public async fetchLatest(channelId: string): Promise<YoutubeFeed> {
    const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
    const xml = await this.requestText(url, 'application/atom+xml, application/xml, text/xml');
    return parseYoutubeFeed(xml);
  }

  /**
   * Returns every upload of the channel when `YOUTUBE_API_KEY` is configured,
   * and falls back to the ~15 latest feed entries otherwise.
   */
  public async fetchAll(channelId: string): Promise<YoutubeFeed> {
    if (!this.apiKey) {
      this.log('YOUTUBE_API_KEY is not set; only the latest ~15 videos are available from the feed.');
      return this.fetchLatest(channelId);
    }

    const playlistId = toUploadsPlaylistId(channelId);
    const videos: AnalysisVideo[] = [];
    const seen = new Set<string>();
    let channelTitle = '';
    let pageToken = '';
    let page = 0;

    do {
      const params = new URLSearchParams({
        part: 'snippet,contentDetails',
        playlistId,
        maxResults: '50'
      });
      if (pageToken) params.set('pageToken', pageToken);

      const json = await this.requestJson<PlaylistItemsResponse>(
        `${API_BASE}/playlistItems?${params.toString()}`
      );
      const items = Array.isArray(json.items) ? json.items : [];

      for (const item of items) {
        const parsed = parsePlaylistItem(item);
        if (!parsed) continue;
        const { channelTitle: itemChannelTitle, ...video } = parsed;
        if (seen.has(video.id)) continue;
        seen.add(video.id);
        videos.push(video);
        channelTitle = channelTitle || itemChannelTitle;
      }

      pageToken = typeof json.nextPageToken === 'string' ? json.nextPageToken : '';
      page++;
    } while (pageToken && page < this.maxPages);

    if (pageToken) {
      this.log(`stopped after ${this.maxPages} page(s); older uploads will be picked up on later runs.`);
    }

    await this.attachViewCounts(videos);

    return { channelId, channelTitle: channelTitle || 'YouTube channel', videos };
  }

  /**
   * View counts are not part of `playlistItems`; they come from `videos.list`
   * (1 quota unit per 50 ids). A failure here only drops the counts, it must
   * not fail the whole channel sync.
   */
  private async attachViewCounts(videos: AnalysisVideo[]): Promise<void> {
    for (let index = 0; index < videos.length; index += 50) {
      const chunk = videos.slice(index, index + 50);
      const params = new URLSearchParams({
        part: 'statistics',
        id: chunk.map((video) => video.id).join(','),
        maxResults: '50'
      });

      try {
        const json = await this.requestJson<VideosResponse>(`${API_BASE}/videos?${params.toString()}`);
        const items = Array.isArray(json.items) ? json.items : [];
        const counts = new Map<string, number>();
        for (const item of items) {
          const views = Number(item?.statistics?.viewCount);
          if (typeof item?.id === 'string' && Number.isFinite(views)) {
            counts.set(item.id, views);
          }
        }
        for (const video of chunk) {
          const views = counts.get(video.id);
          if (views !== undefined) video.views = views;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.log(`view counts unavailable for ${chunk.length} video(s): ${message}`);
      }
    }
  }

  private async requestText(url: string, accept: string): Promise<string> {
    let attempt = 0;

    while (true) {
      attempt++;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await this.fetchImpl(url, {
          method: 'GET',
          headers: { Accept: accept, 'User-Agent': USER_AGENT },
          signal: controller.signal
        });

        if (response.status === 429 || response.status >= 500) {
          if (attempt > this.maxRetries) {
            throw new Error(`YouTube request failed [${response.status}] for ${this.redact(url)}`);
          }
          const retryAfter = Number(response.headers.get('Retry-After'));
          await this.sleep(this.retryDelayMs(attempt, retryAfter));
          continue;
        }

        if (!response.ok) {
          throw new Error(
            `YouTube request failed [${response.status} ${response.statusText}] for ${this.redact(url)}`
          );
        }

        return await response.text();
      } catch (err) {
        if (attempt > this.maxRetries) throw err;
        await this.sleep(this.retryDelayMs(attempt));
      } finally {
        clearTimeout(timer);
      }
    }
  }

  private retryDelayMs(attempt: number, retryAfterSeconds = 0): number {
    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
      return retryAfterSeconds * 1000;
    }
    return this.baseRetryDelayMs * Math.pow(2, attempt);
  }

  private async requestJson<T>(pathWithQuery: string): Promise<T> {
    // YouTube Data API v3 documents the API key as the `key` query parameter,
    // so it is passed that way and then redacted from every error message.
    const url = `${pathWithQuery}&key=${encodeURIComponent(this.apiKey)}`;
    const text = await this.requestText(url, 'application/json');
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error(`YouTube API returned invalid JSON for ${this.redact(url)}`);
    }
  }

  /** Keeps the API key out of logs and thrown messages. */
  private redact(value: string): string {
    return this.apiKey ? value.split(this.apiKey).join('***') : value;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/** The channel page embeds the canonical channel id in several places. */
export function resolveChannelIdFromHtml(html: string): string | null {
  const patterns = [
    /"channelId"\s*:\s*"(UC[0-9A-Za-z_-]{22})"/,
    /"externalId"\s*:\s*"(UC[0-9A-Za-z_-]{22})"/,
    /<meta\s+itemprop="identifier"\s+content="(UC[0-9A-Za-z_-]{22})"/i,
    /<link\s+rel="canonical"\s+href="https:\/\/www\.youtube\.com\/channel\/(UC[0-9A-Za-z_-]{22})"/i
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) return match[1];
  }
  return null;
}

export function parseYoutubeFeed(xml: string): YoutubeFeed {
  const firstEntry = xml.indexOf('<entry>');
  const header = firstEntry >= 0 ? xml.slice(0, firstEntry) : xml;

  const channelTitle =
    decodeXmlEntities(tagText(header, 'title') ?? '').trim() || 'YouTube channel';
  const feedChannelId = header.match(/<id>\s*yt:channel:(UC[0-9A-Za-z_-]{22})\s*<\/id>/)?.[1] ?? '';

  const videos: AnalysisVideo[] = [];
  const seen = new Set<string>();
  const entryPattern = /<entry>([\s\S]*?)<\/entry>/g;

  let match: RegExpExecArray | null;
  while ((match = entryPattern.exec(xml)) !== null) {
    const entry = match[1];
    const id = (tagText(entry, 'yt:videoId') ?? '').trim();
    if (!/^[0-9A-Za-z_-]{6,20}$/.test(id) || seen.has(id)) continue;
    seen.add(id);

    const title = decodeXmlEntities(tagText(entry, 'media:title') ?? tagText(entry, 'title') ?? '').trim();
    const description = decodeXmlEntities(tagText(entry, 'media:description') ?? '').trim();
    const publishedAt = (tagText(entry, 'published') ?? '').trim();

    const thumbnail =
      entry.match(/<media:thumbnail\s+url="([^"]+)"/i)?.[1] ??
      `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
    const viewsRaw = entry.match(/<media:statistics\s+views="(\d+)"/i)?.[1];
    const link =
      entry.match(/<link\s+rel="alternate"\s+href="([^"]+)"/i)?.[1] ??
      `https://www.youtube.com/watch?v=${id}`;

    videos.push({
      id,
      title: title || id,
      description,
      publishedAt,
      thumbnail,
      views: viewsRaw !== undefined ? Number(viewsRaw) : null,
      link
    });
  }

  const channelId = feedChannelId || (xml.match(/<yt:channelId>(UC[0-9A-Za-z_-]{22})<\/yt:channelId>/)?.[1] ?? '');

  return { channelId, channelTitle, videos };
}

interface PlaylistItemThumbnail {
  url?: string;
}

interface PlaylistItem {
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
    channelTitle?: string;
    resourceId?: { videoId?: string };
    thumbnails?: Record<string, PlaylistItemThumbnail>;
  };
  contentDetails?: { videoPublishedAt?: string };
}

interface PlaylistItemsResponse {
  items?: PlaylistItem[];
  nextPageToken?: string;
}

interface VideosResponse {
  items?: Array<{ id?: string; statistics?: { viewCount?: string } }>;
}

/** `UC...` is the channel id; its uploads playlist is the same id with `UU`. */
export function toUploadsPlaylistId(channelId: string): string {
  return channelId.startsWith('UC') ? `UU${channelId.slice(2)}` : channelId;
}

function parsePlaylistItem(item: PlaylistItem): (AnalysisVideo & { channelTitle: string }) | null {
  const snippet = item.snippet;
  const id = snippet?.resourceId?.videoId ?? '';
  if (!/^[0-9A-Za-z_-]{6,20}$/.test(id)) return null;

  const thumbnails = snippet?.thumbnails ?? {};
  const thumbnail =
    thumbnails.high?.url ??
    thumbnails.medium?.url ??
    thumbnails.default?.url ??
    `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

  return {
    id,
    title: (snippet?.title ?? '').trim() || id,
    description: (snippet?.description ?? '').trim(),
    publishedAt: normalizeIso(item.contentDetails?.videoPublishedAt ?? snippet?.publishedAt ?? ''),
    thumbnail,
    views: null,
    link: `https://www.youtube.com/watch?v=${id}`,
    channelTitle: (snippet?.channelTitle ?? '').trim()
  };
}

/** The API uses `...Z`; the RSS feed uses `...+00:00`. Keep one shape. */
function normalizeIso(value: string): string {
  return value.endsWith('Z') ? `${value.slice(0, -1)}+00:00` : value;
}

function tagText(xml: string, tag: string): string | null {  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = xml.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, 'i'));
  return match ? match[1] : null;
}

export function decodeXmlEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => safeCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function safeCodePoint(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return '';
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}
