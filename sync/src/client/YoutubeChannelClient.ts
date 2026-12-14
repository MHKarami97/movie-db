import { spawn } from 'node:child_process';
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
 * Reads the video list of a public YouTube channel without an API key.
 *
 *  - `fetchArchive` runs `yt-dlp` against the channel's `/videos` tab and
 *    returns every upload; it is used the first time a channel is mirrored.
 *  - `fetchLatest` reads the official RSS/Atom feed, which only exposes the
 *    latest ~15 uploads; it is used for the 12-hourly refresh afterwards.
 *  - `fetchDurations` fills in the length of videos, because the RSS feed does
 *    not carry it.
 *  - `resolveChannelId` reads the channel page once to turn an `@handle` into
 *    the `UC...` id the RSS feed needs.
 *
 * View, like and dislike counts are never taken from YouTube: they come from
 * the third-party Return YouTube Dislike API in the stats pass of the job.
 * Length in seconds does come from yt-dlp, which reads it from the video itself.
 */
export class YoutubeChannelClient {
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;
  private readonly ytDlpPath: string;
  private readonly archiveTimeoutMs: number;
  private readonly durationTimeoutMs: number;
  private readonly log: (message: string) => void;

  constructor(options?: {
    fetchImpl?: FetchLike;
    timeoutMs?: number;
    maxRetries?: number;
    baseRetryDelayMs?: number;
    ytDlpPath?: string;
    archiveTimeoutMs?: number;
    durationTimeoutMs?: number;
    log?: (message: string) => void;
  }) {
    this.fetchImpl = options?.fetchImpl ?? fetch;
    this.timeoutMs = options?.timeoutMs ?? CONFIG.analysis.requestTimeoutMs;
    this.maxRetries = options?.maxRetries ?? CONFIG.analysis.maxRetries;
    this.baseRetryDelayMs = options?.baseRetryDelayMs ?? CONFIG.analysis.baseRetryDelayMs;
    this.ytDlpPath = (options?.ytDlpPath ?? process.env.YTDLP_PATH ?? CONFIG.analysis.ytDlpPath).trim();
    this.archiveTimeoutMs = options?.archiveTimeoutMs ?? CONFIG.analysis.archiveTimeoutMs;
    this.durationTimeoutMs = options?.durationTimeoutMs ?? CONFIG.analysis.durationTimeoutMs;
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
   * Reads every upload of the channel straight from YouTube through `yt-dlp`.
   *
   * `--flat-playlist` keeps it to one request per page instead of one per
   * video, and `youtubetab:approximate_date` turns the relative "2 years ago"
   * labels into an approximate absolute date so the list can be sorted.
   *
   * A failure throws, so the caller keeps whatever it already stored instead
   * of persisting a half-read archive.
   */
  public async fetchArchive(channelUrl: string): Promise<YoutubeFeed> {
    const url = channelVideosUrl(channelUrl);
    const json = await this.execYtDlp(
      [
        '--flat-playlist',
        '--dump-single-json',
        '--no-warnings',
        '--ignore-errors',
        '--extractor-args',
        'youtubetab:approximate_date',
        ...this.ytDlpNetworkArgs(),
        url
      ],
      this.archiveTimeoutMs,
      url
    );
    const feed = parseYtDlpChannel(json, channelUrl);

    if (feed.videos.length === 0) {
      throw new Error(`yt-dlp returned no videos for ${channelUrl}`);
    }

    this.log(`archive read: ${feed.videos.length} video(s) from ${url}`);
    return feed;
  }

  /**
   * Reads the length of specific videos with one `yt-dlp` process. Used to
   * backfill the duration of videos appended from the RSS feed, which does not
   * carry it. Unknown lengths come back as `null`; the whole map is empty if
   * yt-dlp is unavailable, so the caller keeps `null` and retries next run.
   */
  public async fetchDurations(ids: string[], timeoutMs?: number): Promise<Map<string, number | null>> {
    const result = new Map<string, number | null>();
    const unique = Array.from(new Set(ids.filter((id) => /^[0-9A-Za-z_-]{6,20}$/.test(id))));
    if (unique.length === 0) return result;

    const urls = unique.map((id) => `https://www.youtube.com/watch?v=${id}`);
    const stdout = await this.execYtDlp(
      [
        '--skip-download',
        '--no-warnings',
        '--ignore-errors',
        '--print',
        '%(id)s\t%(duration)s',
        ...this.ytDlpNetworkArgs(),
        ...urls
      ],
      timeoutMs ?? this.durationTimeoutMs,
      urls[0],
      // A single unavailable video can make yt-dlp exit non-zero even though
      // the other lines are fine; keep whatever was printed.
      true
    );

    return parseYtDlpDurations(stdout);
  }

  private ytDlpNetworkArgs(): string[] {
    return ['--retries', '3', '--socket-timeout', '30'];
  }

  private execYtDlp(
    args: string[],
    timeoutMs: number,
    label: string,
    tolerateFailure = false
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      let stdout = '';
      let stderr = '';
      let settled = false;

      const child = spawn(this.ytDlpPath, args, { windowsHide: true });

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill();
        reject(new Error(`yt-dlp timed out after ${timeoutMs}ms for ${label}`));
      }, timeoutMs);

      child.stdout?.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });

      child.on('error', (err: NodeJS.ErrnoException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err.code === 'ENOENT') {
          reject(
            new Error(
              `yt-dlp was not found ("${this.ytDlpPath}"). Install it or set YTDLP_PATH to its executable.`
            )
          );
          return;
        }
        reject(err);
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code !== 0 && !tolerateFailure) {
          reject(
            new Error(
              `yt-dlp exited with code ${code} for ${label}: ${stderr.trim().slice(0, 300)}`
            )
          );
          return;
        }
        resolve(stdout);
      });
    });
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

/** The `/videos` tab is the uploads list; other tabs (shorts, live) are skipped. */
export function channelVideosUrl(channelUrl: string): string {
  const base = channelUrl.trim().replace(/\/+$/, '');
  return base.endsWith('/videos') ? base : `${base}/videos`;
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
    const publishedAt = (tagText(entry, 'published') ?? '').trim();

    const thumbnail =
      entry.match(/<media:thumbnail\s+url="([^"]+)"/i)?.[1] ??
      `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
    const link =
      entry.match(/<link\s+rel="alternate"\s+href="([^"]+)"/i)?.[1] ??
      `https://www.youtube.com/watch?v=${id}`;

    videos.push({
      id,
      title: title || id,
      publishedAt,
      thumbnail,
      link,
      // The Atom feed has no length; the job backfills it with yt-dlp.
      duration: null,
      views: null,
      likes: null,
      dislikes: null,
      statsAt: 0
    });
  }

  const channelId = feedChannelId || (xml.match(/<yt:channelId>(UC[0-9A-Za-z_-]{22})<\/yt:channelId>/)?.[1] ?? '');

  return { channelId, channelTitle, videos };
}

interface YtDlpEntry {
  id?: string;
  title?: string;
  timestamp?: number | null;
  upload_date?: string | null;
  duration?: number | null;
}

interface YtDlpChannel {
  channel_id?: string;
  channel?: string;
  uploader?: string;
  title?: string;
  entries?: Array<YtDlpEntry | null>;
}

/**
 * Normalises the `yt-dlp --dump-single-json` payload of a channel's videos
 * tab. Entries without a usable id are skipped; entries without a date keep
 * an empty `publishedAt` rather than inventing one.
 */
export function parseYtDlpChannel(raw: string, channelUrl: string): YoutubeFeed {
  let json: YtDlpChannel;
  try {
    json = JSON.parse(raw) as YtDlpChannel;
  } catch {
    throw new Error(`yt-dlp returned invalid JSON for ${channelUrl}`);
  }

  const videos: AnalysisVideo[] = [];
  const seen = new Set<string>();

  for (const entry of Array.isArray(json.entries) ? json.entries : []) {
    if (!entry) continue;
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!/^[0-9A-Za-z_-]{6,20}$/.test(id) || seen.has(id)) continue;
    seen.add(id);

    const publishedAt = toIsoFromTimestamp(entry.timestamp) || toIsoFromUploadDate(entry.upload_date);
    const duration =
      typeof entry.duration === 'number' && Number.isFinite(entry.duration) && entry.duration > 0
        ? Math.round(entry.duration)
        : null;

    videos.push({
      id,
      title: (entry.title ?? '').trim() || id,
      publishedAt,
      thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      link: `https://www.youtube.com/watch?v=${id}`,
      duration,
      views: null,
      likes: null,
      dislikes: null,
      statsAt: 0
    });
  }

  const channelTitle = (json.channel ?? json.uploader ?? json.title ?? '').trim() || 'YouTube channel';
  const channelId = (json.channel_id ?? '').trim() || resolveChannelIdFromHtml(channelUrl) || '';

  return { channelId, channelTitle, videos };
}

/**
 * Parses the `%(id)s\t%(duration)s` lines printed by `yt-dlp --print`.
 * `NA` (or any non-positive number) becomes `null`; malformed lines are
 * skipped.
 */
export function parseYtDlpDurations(stdout: string): Map<string, number | null> {
  const result = new Map<string, number | null>();
  for (const line of stdout.split(/\r?\n/)) {
    const [rawId, rawDuration] = line.split('\t');
    const id = (rawId ?? '').trim();
    if (!/^[0-9A-Za-z_-]{6,20}$/.test(id)) continue;
    const seconds = Number(rawDuration);
    result.set(id, Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : null);
  }
  return result;
}

function toIsoFromTimestamp(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
  const date = new Date(value * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().replace(/\.\d{3}Z$/, '+00:00');
}

function toIsoFromUploadDate(value: string | null | undefined): string {
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (!match) return '';
  return `${match[1]}-${match[2]}-${match[3]}T00:00:00+00:00`;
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
