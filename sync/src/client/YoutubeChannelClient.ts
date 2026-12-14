import { CONFIG } from '../config.js';
import { AnalysisVideo } from '../types.js';

export interface YoutubeFeed {
  channelId: string;
  channelTitle: string;
  videos: AnalysisVideo[];
}

const USER_AGENT =
  'Mozilla/5.0 (compatible; movie-db-analysis-sync/1.0; +https://github.com/mhkarami97/movie-db)';

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Reads a public YouTube channel without an API key:
 *  - the channel page is used once to resolve the `@handle` to a channel id,
 *  - the public channel feed (RSS/Atom) is then polled for the latest uploads.
 *
 * The feed only exposes the latest entries, which is enough for a job that runs
 * every 12 hours: uploads are appended to our own list and older rows are kept
 * forever, so nothing already synced is lost when it falls out of the feed.
 */
export class YoutubeChannelClient {
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;

  constructor(options?: {
    fetchImpl?: FetchLike;
    timeoutMs?: number;
    maxRetries?: number;
    baseRetryDelayMs?: number;
  }) {
    this.fetchImpl = options?.fetchImpl ?? fetch;
    this.timeoutMs = options?.timeoutMs ?? CONFIG.analysis.requestTimeoutMs;
    this.maxRetries = options?.maxRetries ?? CONFIG.analysis.maxRetries;
    this.baseRetryDelayMs = options?.baseRetryDelayMs ?? CONFIG.analysis.baseRetryDelayMs;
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
            throw new Error(`YouTube request failed [${response.status}] for ${url}`);
          }
          const retryAfter = Number(response.headers.get('Retry-After'));
          await this.sleep(this.retryDelayMs(attempt, retryAfter));
          continue;
        }

        if (!response.ok) {
          throw new Error(`YouTube request failed [${response.status} ${response.statusText}] for ${url}`);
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

function tagText(xml: string, tag: string): string | null {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
