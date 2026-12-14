import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  channelVideosUrl,
  parseYoutubeFeed,
  parseYtDlpChannel,
  parseYtDlpDurations,
  resolveChannelIdFromHtml,
  YoutubeFeed
} from '../src/client/YoutubeChannelClient.js';
import {
  AnalysisFeedClient,
  AnalysisStatsClient,
  mergeVideos,
  YoutubeAnalysisJob
} from '../src/services/YoutubeAnalysisJob.js';
import { AnalysisChannelConfig, AnalysisVideo } from '../src/types.js';

const CHANNEL_ID = 'UCabcdefghijklmnopqrstuv';

const channels: AnalysisChannelConfig[] = [
  { slug: 'filmbaz', handle: '@Filmbaz', url: 'https://www.youtube.com/@Filmbaz', fallbackTitle: 'Filmbaz' },
  { slug: 'second', handle: '@Second', url: 'https://www.youtube.com/@Second', fallbackTitle: 'Second' }
];

const createdDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'analysis-test-'));
  createdDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of createdDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function video(
  id: string,
  publishedAt: string,
  extra: Partial<Pick<AnalysisVideo, 'views' | 'likes' | 'dislikes' | 'statsAt' | 'duration'>> = {}
): AnalysisVideo {
  return {
    id,
    title: `Video ${id}`,
    publishedAt,
    thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
    link: `https://www.youtube.com/watch?v=${id}`,
    duration: extra.duration ?? null,
    views: extra.views ?? null,
    likes: extra.likes ?? null,
    dislikes: extra.dislikes ?? null,
    statsAt: extra.statsAt ?? 0
  };
}

function writeChannelFile(dataDir: string, videos: AnalysisVideo[]): string {
  const file = path.join(dataDir, 'analysis', 'filmbaz.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify({
      generatedAt: '2026-01-01T00:00:00.000Z',
      channel: {
        id: CHANNEL_ID,
        slug: 'filmbaz',
        title: 'Filmbaz',
        handle: '@Filmbaz',
        url: 'https://www.youtube.com/@Filmbaz'
      },
      videos
    })
  );
  return file;
}

class FakeClient implements AnalysisFeedClient {
  public resolved: string[] = [];
  public latest: string[] = [];
  public archives: string[] = [];
  public feedByChannel = new Map<string, YoutubeFeed>();
  public archiveByUrl = new Map<string, YoutubeFeed>();
  public failLatestOnce = false;
  public failArchiveOnce = false;
  public durationRequests: string[][] = [];
  public durations = new Map<string, number | null>();
  public failDurations = false;

  public async resolveChannelId(channelUrl: string): Promise<string> {
    this.resolved.push(channelUrl);
    return CHANNEL_ID;
  }

  public async fetchDurations(ids: string[]): Promise<Map<string, number | null>> {
    this.durationRequests.push(ids);
    if (this.failDurations) throw new Error('yt-dlp unavailable');
    const result = new Map<string, number | null>();
    for (const id of ids) result.set(id, this.durations.get(id) ?? null);
    return result;
  }

  public async fetchLatest(channelId: string): Promise<YoutubeFeed> {
    this.latest.push(channelId);
    if (this.failLatestOnce) {
      this.failLatestOnce = false;
      throw new Error('feed unavailable');
    }
    const feed = this.feedByChannel.get(channelId);
    if (!feed) throw new Error(`no feed for ${channelId}`);
    return feed;
  }

  public async fetchArchive(channelUrl: string): Promise<YoutubeFeed> {
    this.archives.push(channelUrl);
    if (this.failArchiveOnce) {
      this.failArchiveOnce = false;
      throw new Error('archive unavailable');
    }
    const feed = this.archiveByUrl.get(channelUrl);
    if (!feed) throw new Error(`no archive for ${channelUrl}`);
    return feed;
  }
}

class FakeStats implements AnalysisStatsClient {
  public requested: string[] = [];
  public failIds = new Set<string>();
  public circuitOpen = false;

  public isCircuitOpen(): boolean {
    return this.circuitOpen;
  }

  public async fetch(videoId: string): Promise<{ views: number; likes: number; dislikes: number }> {
    this.requested.push(videoId);
    if (this.failIds.has(videoId)) throw new Error('stats unavailable');
    return { views: 1000, likes: 100, dislikes: 10 };
  }
}

describe('YoutubeAnalysisJob', () => {
  it('reads the full archive on the first run and writes one file per channel plus an index', async () => {
    const dataDir = tempDir();
    const client = new FakeClient();
    client.archiveByUrl.set(channels[0].url, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [
        video('a', '2026-01-02T00:00:00+00:00', { duration: 754 }),
        video('b', '2026-01-01T00:00:00+00:00', { duration: 61 })
      ]
    });

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: new FakeStats(),
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(client.archives).toEqual([channels[0].url]);
    expect(client.latest).toHaveLength(0);
    expect(result.added).toBe(2);
    expect(result.failed).toBe(0);

    const channelFile = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'analysis', 'filmbaz.json'), 'utf-8')
    );
    expect(channelFile.channel).toMatchObject({ slug: 'filmbaz', title: 'Filmbaz', id: CHANNEL_ID });
    expect(channelFile.videos.map((v: AnalysisVideo) => v.id)).toEqual(['a', 'b']);
    expect(channelFile.videos.map((v: AnalysisVideo) => v.duration)).toEqual([754, 61]);

    const index = JSON.parse(fs.readFileSync(path.join(dataDir, 'analysis', 'channels.json'), 'utf-8'));
    expect(index.channels).toHaveLength(1);
    expect(index.channels[0]).toMatchObject({ slug: 'filmbaz', videoCount: 2, lastVideoAt: '2026-01-02T00:00:00+00:00' });
  });

  it('only reads the latest feed once a channel file exists and appends new videos', async () => {
    const dataDir = tempDir();
    const channelFile = writeChannelFile(dataDir, [
      video('old', '2025-12-01T00:00:00+00:00', { views: 500, statsAt: Date.parse('2026-01-02T00:00:00Z') })
    ]);

    const client = new FakeClient();
    client.feedByChannel.set(CHANNEL_ID, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [video('new', '2026-01-02T00:00:00+00:00')]
    });

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: new FakeStats(),
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(client.latest).toEqual([CHANNEL_ID]);
    expect(client.archives).toHaveLength(0);
    expect(result.added).toBe(1);
    const stored = JSON.parse(fs.readFileSync(channelFile, 'utf-8'));
    expect(stored.videos.map((v: AnalysisVideo) => v.id)).toEqual(['new', 'old']);
    expect(stored.videos[1].views).toBe(500);
  });

  it('keeps the old file when a channel fails', async () => {
    const dataDir = tempDir();
    const firstFile = writeChannelFile(dataDir, [video('old', '2025-12-01T00:00:00+00:00')]);
    const previous = fs.readFileSync(firstFile, 'utf-8');

    const client = new FakeClient();
    client.failLatestOnce = true;
    client.feedByChannel.set(CHANNEL_ID, {
      channelId: CHANNEL_ID,
      channelTitle: 'Second',
      videos: [video('second-video', '2026-01-02T00:00:00+00:00')]
    });
    client.archiveByUrl.set(channels[1].url, {
      channelId: CHANNEL_ID,
      channelTitle: 'Second',
      videos: [video('second-video', '2026-01-02T00:00:00+00:00')]
    });

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: new FakeStats(),
      channels,
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(result.failed).toBe(1);
    expect(fs.readFileSync(firstFile, 'utf-8')).toBe(previous);
    expect(result.index.channels.map((c) => c.slug)).toEqual(['filmbaz', 'second']);
  });

  it('writes nothing in dry-run mode and sends no request', async () => {
    const dataDir = tempDir();
    const client = new FakeClient();

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: new FakeStats(),
      channels: [channels[0]],
      dryRun: true,
      log: () => undefined
    }).run();

    expect(client.latest).toHaveLength(0);
    expect(client.archives).toHaveLength(0);
    expect(client.resolved).toHaveLength(0);
    expect(result.written).toBe(0);
    expect(fs.existsSync(path.join(dataDir, 'analysis'))).toBe(false);
  });
});

describe('analysis stats pass', () => {
  it('stores view, like and dislike counts from the stats client', async () => {
    const dataDir = tempDir();
    const client = new FakeClient();
    client.archiveByUrl.set(channels[0].url, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [video('a', '2026-01-02T00:00:00+00:00')]
    });
    const stats = new FakeStats();

    await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: stats,
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    const stored = JSON.parse(fs.readFileSync(path.join(dataDir, 'analysis', 'filmbaz.json'), 'utf-8'));
    expect(stats.requested).toEqual(['a']);
    expect(stored.videos[0]).toMatchObject({
      views: 1000,
      likes: 100,
      dislikes: 10,
      statsAt: Date.parse('2026-01-03T00:00:00Z')
    });
  });

  it('respects the per-run stats budget', async () => {
    const dataDir = tempDir();
    const client = new FakeClient();
    client.archiveByUrl.set(channels[0].url, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [video('a', '2026-01-02T00:00:00+00:00'), video('b', '2026-01-01T00:00:00+00:00')]
    });
    const stats = new FakeStats();

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: stats,
      statsBudgetPerRun: 1,
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(result.statsFetched).toBe(1);
    expect(stats.requested).toEqual(['a']);
  });

  it('keeps the previous numbers when a stats lookup fails', async () => {
    const dataDir = tempDir();
    const channelFile = writeChannelFile(dataDir, [
      video('old', '2025-12-01T00:00:00+00:00', { views: 500, likes: 50, dislikes: 5, statsAt: 0 })
    ]);
    const client = new FakeClient();
    client.feedByChannel.set(CHANNEL_ID, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [video('old', '2025-12-01T00:00:00+00:00')]
    });
    const stats = new FakeStats();
    stats.failIds.add('old');

    await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: stats,
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    const stored = JSON.parse(fs.readFileSync(channelFile, 'utf-8'));
    expect(stored.videos[0]).toMatchObject({ views: 500, likes: 50, dislikes: 5, statsAt: 0 });
  });
});

describe('analysis duration pass', () => {
  it('backfills the duration of videos appended from the feed', async () => {
    const dataDir = tempDir();
    const channelFile = writeChannelFile(dataDir, [
      video('old', '2025-12-01T00:00:00+00:00', { duration: 300 })
    ]);

    const client = new FakeClient();
    client.feedByChannel.set(CHANNEL_ID, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [video('new', '2026-01-02T00:00:00+00:00')]
    });
    client.durations.set('new', 642);

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: new FakeStats(),
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(client.durationRequests).toEqual([['new']]);
    expect(result.durationsFetched).toBe(1);
    const stored = JSON.parse(fs.readFileSync(channelFile, 'utf-8'));
    expect(stored.videos.map((v: AnalysisVideo) => [v.id, v.duration])).toEqual([
      ['new', 642],
      ['old', 300]
    ]);
  });

  it('keeps null and still writes the channel when the backfill fails', async () => {
    const dataDir = tempDir();
    const channelFile = writeChannelFile(dataDir, [video('old', '2025-12-01T00:00:00+00:00')]);

    const client = new FakeClient();
    client.feedByChannel.set(CHANNEL_ID, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [video('old', '2025-12-01T00:00:00+00:00')]
    });
    client.failDurations = true;

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: new FakeStats(),
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(result.failed).toBe(0);
    expect(result.durationsFetched).toBe(0);
    const stored = JSON.parse(fs.readFileSync(channelFile, 'utf-8'));
    expect(stored.videos[0].duration).toBeNull();
  });

  it('respects the per-run duration budget', async () => {
    const dataDir = tempDir();
    const client = new FakeClient();
    client.archiveByUrl.set(channels[0].url, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [
        video('a', '2026-01-02T00:00:00+00:00'),
        video('b', '2026-01-01T00:00:00+00:00')
      ]
    });
    client.durations.set('a', 100).set('b', 200);

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      statsClient: new FakeStats(),
      durationBudgetPerRun: 1,
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(client.durationRequests).toEqual([['a']]);
    expect(result.durationsFetched).toBe(1);
  });
});

describe('mergeVideos', () => {
  it('drops fields that are no longer stored, such as the old description', () => {
    const legacy = {
      ...video('a', '2026-01-01T00:00:00+00:00'),
      description: 'legacy description'
    } as unknown as AnalysisVideo;

    const merged = mergeVideos([legacy], [video('a', '2026-01-01T00:00:00+00:00')]);

    expect(merged.videos[0]).not.toHaveProperty('description');
    expect(merged.updated).toBe(0);
  });

  it('keeps stored stats when the feed omits them', () => {
    const stored = video('a', '2026-01-01T00:00:00+00:00', {
      views: 5,
      likes: 2,
      dislikes: 1,
      statsAt: 123
    });

    const merged = mergeVideos([stored], [video('a', '2026-01-01T00:00:00+00:00')]);

    expect(merged.videos[0]).toMatchObject({ views: 5, likes: 2, dislikes: 1, statsAt: 123 });
  });

  it('keeps the stored duration when the feed omits it', () => {
    const stored = video('a', '2026-01-01T00:00:00+00:00', { duration: 480 });

    const merged = mergeVideos([stored], [video('a', '2026-01-01T00:00:00+00:00')]);

    expect(merged.videos[0].duration).toBe(480);
    expect(merged.updated).toBe(0);
  });

  it('takes a better duration from the archive and reports the update', () => {
    const stored = video('a', '2026-01-01T00:00:00+00:00');

    const merged = mergeVideos([stored], [video('a', '2026-01-01T00:00:00+00:00', { duration: 480 })]);

    expect(merged.videos[0].duration).toBe(480);
    expect(merged.updated).toBe(1);
  });
});

describe('YouTube feed parsing', () => {
  it('resolves a channel id from the channel page', () => {
    const html = '<script>{"externalId":"UCabcdefghijklmnopqrstuv","channelId":"UCabcdefghijklmnopqrstuv"}</script>';
    expect(resolveChannelIdFromHtml(html)).toBe(CHANNEL_ID);
    expect(resolveChannelIdFromHtml('<html></html>')).toBeNull();
  });

  it('builds the videos-tab URL', () => {
    expect(channelVideosUrl('https://www.youtube.com/@Filmbaz')).toBe('https://www.youtube.com/@Filmbaz/videos');
    expect(channelVideosUrl('https://www.youtube.com/@Filmbaz/videos/')).toBe('https://www.youtube.com/@Filmbaz/videos');
  });

  it('parses titles, thumbnails and entities without description or views', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
        <title>Filmbaz &amp; Friends</title>
        <id>yt:channel:${CHANNEL_ID}</id>
        <entry>
          <id>yt:video:abc123</id>
          <yt:videoId>abc123</yt:videoId>
          <title>Old title</title>
          <published>2026-01-02T10:00:00+00:00</published>
          <link rel="alternate" href="https://www.youtube.com/watch?v=abc123"/>
          <media:group>
            <media:title>New &quot;Trailer&quot;</media:title>
            <media:description>Line 1&#10;Line 2</media:description>
            <media:thumbnail url="https://i.ytimg.com/vi/abc123/hqdefault.jpg"/>
            <media:statistics views="1234"/>
          </media:group>
        </entry>
      </feed>`;

    const feed = parseYoutubeFeed(xml);

    expect(feed.channelId).toBe(CHANNEL_ID);
    expect(feed.channelTitle).toBe('Filmbaz & Friends');
    expect(feed.videos).toHaveLength(1);
    expect(feed.videos[0]).toEqual({
      id: 'abc123',
      title: 'New "Trailer"',
      publishedAt: '2026-01-02T10:00:00+00:00',
      thumbnail: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg',
      link: 'https://www.youtube.com/watch?v=abc123',
      duration: null,
      views: null,
      likes: null,
      dislikes: null,
      statsAt: 0
    });
    expect(feed.videos[0]).not.toHaveProperty('description');
  });

  it('normalises a yt-dlp channel dump, using approximate dates', () => {
    const raw = JSON.stringify({
      channel_id: CHANNEL_ID,
      channel: 'Filmbaz',
      entries: [
        { id: 'vidAAAAAAAA', title: 'First', timestamp: 1767225600, duration: 754 },
        { id: 'vidBBBBBBBB', title: 'Second', upload_date: '20251201', duration: 61.4 },
        { id: 'vidCCCCCCCC', title: 'Undated' },
        { id: 'bad id!', title: 'Skipped' },
        null
      ]
    });

    const feed = parseYtDlpChannel(raw, 'https://www.youtube.com/@Filmbaz');

    expect(feed.channelId).toBe(CHANNEL_ID);
    expect(feed.channelTitle).toBe('Filmbaz');
    expect(feed.videos.map((v) => v.id)).toEqual(['vidAAAAAAAA', 'vidBBBBBBBB', 'vidCCCCCCCC']);
    expect(feed.videos[0].publishedAt).toBe('2026-01-01T00:00:00+00:00');
    expect(feed.videos[1].publishedAt).toBe('2025-12-01T00:00:00+00:00');
    expect(feed.videos[2].publishedAt).toBe('');
    expect(feed.videos[0].thumbnail).toBe('https://i.ytimg.com/vi/vidAAAAAAAA/mqdefault.jpg');
    expect(feed.videos.map((v) => v.duration)).toEqual([754, 61, null]);
  });

  it('rejects invalid yt-dlp JSON', () => {
    expect(() => parseYtDlpChannel('not json', 'https://www.youtube.com/@Filmbaz')).toThrow(/invalid JSON/);
  });

  it('parses the duration lines printed by yt-dlp', () => {
    const stdout = ['vidAAAAAAAA\t754', 'vidBBBBBBBB\tNA', 'vidCCCCCCCC\t0', 'garbage line'].join('\n');

    const durations = parseYtDlpDurations(stdout);

    expect(durations.get('vidAAAAAAAA')).toBe(754);
    expect(durations.get('vidBBBBBBBB')).toBeNull();
    expect(durations.get('vidCCCCCCCC')).toBeNull();
    expect(durations.size).toBe(3);
  });
});
