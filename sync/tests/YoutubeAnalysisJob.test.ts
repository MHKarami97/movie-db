import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseYoutubeFeed, resolveChannelIdFromHtml, YoutubeChannelClient, YoutubeFeed } from '../src/client/YoutubeChannelClient.js';
import { AnalysisFeedClient, YoutubeAnalysisJob } from '../src/services/YoutubeAnalysisJob.js';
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

function video(id: string, publishedAt: string, views: number | null = 100): AnalysisVideo {
  return {
    id,
    title: `Video ${id}`,
    description: `Description ${id}`,
    publishedAt,
    thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
    views,
    link: `https://www.youtube.com/watch?v=${id}`
  };
}

class FakeClient implements AnalysisFeedClient {
  public resolved: string[] = [];
  public fetched: string[] = [];
  public feedByChannel = new Map<string, YoutubeFeed>();
  public failFetchOnce = false;

  public async resolveChannelId(channelUrl: string): Promise<string> {
    this.resolved.push(channelUrl);
    return CHANNEL_ID;
  }

  public async fetchLatest(channelId: string): Promise<YoutubeFeed> {
    this.fetched.push(channelId);
    if (this.failFetchOnce) {
      this.failFetchOnce = false;
      throw new Error('feed unavailable');
    }
    const feed = this.feedByChannel.get(channelId);
    if (!feed) throw new Error(`no feed for ${channelId}`);
    return feed;
  }
}

describe('YoutubeAnalysisJob', () => {
  it('writes one file per channel plus a channels index', async () => {
    const dataDir = tempDir();
    const client = new FakeClient();
    client.feedByChannel.set(CHANNEL_ID, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [video('a', '2026-01-02T00:00:00+00:00'), video('b', '2026-01-01T00:00:00+00:00')]
    });

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(result.added).toBe(2);
    expect(result.failed).toBe(0);

    const channelFile = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'analysis', 'filmbaz.json'), 'utf-8')
    );
    expect(channelFile.channel).toMatchObject({ slug: 'filmbaz', title: 'Filmbaz', id: CHANNEL_ID });
    expect(channelFile.videos.map((v: AnalysisVideo) => v.id)).toEqual(['a', 'b']);

    const index = JSON.parse(fs.readFileSync(path.join(dataDir, 'analysis', 'channels.json'), 'utf-8'));
    expect(index.channels).toHaveLength(1);
    expect(index.channels[0]).toMatchObject({ slug: 'filmbaz', videoCount: 2, lastVideoAt: '2026-01-02T00:00:00+00:00' });
  });

  it('appends new videos and keeps videos that left the feed', async () => {
    const dataDir = tempDir();
    const channelFile = path.join(dataDir, 'analysis', 'filmbaz.json');
    fs.mkdirSync(path.dirname(channelFile), { recursive: true });
    fs.writeFileSync(
      channelFile,
      JSON.stringify({
        generatedAt: '2026-01-01T00:00:00.000Z',
        channel: {
          id: CHANNEL_ID,
          slug: 'filmbaz',
          title: 'Filmbaz',
          handle: '@Filmbaz',
          url: 'https://www.youtube.com/@Filmbaz'
        },
        videos: [video('old', '2025-12-01T00:00:00+00:00', 500)]
      })
    );

    const client = new FakeClient();
    client.feedByChannel.set(CHANNEL_ID, {
      channelId: CHANNEL_ID,
      channelTitle: 'Filmbaz',
      videos: [video('new', '2026-01-02T00:00:00+00:00', 10)]
    });

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      channels: [channels[0]],
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(result.added).toBe(1);
    const stored = JSON.parse(fs.readFileSync(channelFile, 'utf-8'));
    expect(stored.videos.map((v: AnalysisVideo) => v.id)).toEqual(['new', 'old']);
    expect(stored.videos[1].views).toBe(500);
  });

  it('does not touch the channel data and keeps the old file when a channel fails', async () => {
    const dataDir = tempDir();
    const firstFile = path.join(dataDir, 'analysis', 'filmbaz.json');
    fs.mkdirSync(path.dirname(firstFile), { recursive: true });
    const previous = {
      generatedAt: '2026-01-01T00:00:00.000Z',
      channel: {
        id: CHANNEL_ID,
        slug: 'filmbaz',
        title: 'Filmbaz',
        handle: '@Filmbaz',
        url: 'https://www.youtube.com/@Filmbaz'
      },
      videos: [video('old', '2025-12-01T00:00:00+00:00')]
    };
    fs.writeFileSync(firstFile, JSON.stringify(previous));

    const client = new FakeClient();
    client.failFetchOnce = true;
    client.feedByChannel.set(CHANNEL_ID, {
      channelId: CHANNEL_ID,
      channelTitle: 'Second',
      videos: [video('second-video', '2026-01-02T00:00:00+00:00')]
    });

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      channels,
      now: new Date('2026-01-03T00:00:00Z'),
      log: () => undefined
    }).run();

    expect(result.failed).toBe(1);
    // The failing channel reused its stored id, so only the feed call failed.
    expect(fs.readFileSync(firstFile, 'utf-8')).toBe(JSON.stringify(previous));
    expect(result.index.channels.map((c) => c.slug)).toEqual(['filmbaz', 'second']);
  });

  it('writes nothing in dry-run mode and sends no request', async () => {
    const dataDir = tempDir();
    const client = new FakeClient();

    const result = await new YoutubeAnalysisJob({
      dataDir,
      client,
      channels: [channels[0]],
      dryRun: true,
      log: () => undefined
    }).run();

    expect(client.fetched).toHaveLength(0);
    expect(client.resolved).toHaveLength(0);
    expect(result.written).toBe(0);
    expect(fs.existsSync(path.join(dataDir, 'analysis'))).toBe(false);
  });
});

function playlistItem(id: string, publishedAt: string, channelTitle = 'Filmbaz') {
  return {
    snippet: {
      title: `Video ${id}`,
      description: `Description ${id}`,
      publishedAt,
      channelTitle,
      resourceId: { videoId: id },
      thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } }
    },
    contentDetails: { videoPublishedAt: publishedAt }
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });
}

describe('YouTube Data API full archive', () => {
  it('pages through the uploads playlist and attaches view counts', async () => {
    const requests: string[] = [];

    const fetchImpl = async (url: string): Promise<Response> => {
      requests.push(url);

      if (url.includes('/playlistItems')) {
        const pageToken = new URL(url).searchParams.get('pageToken');
        if (!pageToken) {
          return jsonResponse({
            items: [
              playlistItem('vidAAAAAAAA', '2026-02-01T00:00:00Z'),
              playlistItem('vidBBBBBBBB', '2026-01-01T00:00:00Z')
            ],
            nextPageToken: 'page-2'
          });
        }
        return jsonResponse({ items: [playlistItem('vidCCCCCCCC', '2025-12-01T00:00:00Z')] });
      }

      return jsonResponse({
        items: [
          { id: 'vidAAAAAAAA', statistics: { viewCount: '1500' } },
          { id: 'vidBBBBBBBB', statistics: { viewCount: '90' } },
          { id: 'vidCCCCCCCC', statistics: { viewCount: '7' } }
        ]
      });
    };

    const client = new YoutubeChannelClient({
      fetchImpl,
      apiKey: 'test-key',
      log: () => undefined
    });

    const feed = await client.fetchAll(CHANNEL_ID);

    expect(feed.channelTitle).toBe('Filmbaz');
    expect(feed.videos.map((video) => video.id)).toEqual(['vidAAAAAAAA', 'vidBBBBBBBB', 'vidCCCCCCCC']);
    expect(feed.videos[0]).toMatchObject({
      publishedAt: '2026-02-01T00:00:00+00:00',
      views: 1500,
      thumbnail: 'https://i.ytimg.com/vi/vidAAAAAAAA/hqdefault.jpg',
      link: 'https://www.youtube.com/watch?v=vidAAAAAAAA'
    });

    const playlistRequests = requests.filter((url) => url.includes('/playlistItems'));
    expect(playlistRequests).toHaveLength(2);
    expect(playlistRequests[0]).toContain('playlistId=UUabcdefghijklmnopqrstuv');
    expect(decodeURIComponent(playlistRequests[0])).toContain('key=test-key');
  });

  it('redacts the API key from request errors', async () => {
    const fetchImpl = async (): Promise<Response> => new Response('denied', { status: 403 });

    const client = new YoutubeChannelClient({
      fetchImpl,
      apiKey: 'super-secret-key',
      maxRetries: 0,
      log: () => undefined
    });

    await expect(client.fetchAll(CHANNEL_ID)).rejects.toThrow(/key=\*\*\*/);
    await expect(client.fetchAll(CHANNEL_ID)).rejects.not.toThrow(/super-secret-key/);
  });

  it('falls back to the RSS feed when no API key is configured', async () => {
    const urls: string[] = [];
    const fetchImpl = async (url: string): Promise<Response> => {
      urls.push(url);
      return new Response(`<feed><title>Filmbaz</title></feed>`, { status: 200 });
    };
    const client = new YoutubeChannelClient({ fetchImpl, apiKey: '' });
    const feed = await client.fetchAll(CHANNEL_ID);

    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('feeds/videos.xml');
    expect(feed.channelTitle).toBe('Filmbaz');
  });

  it('keeps the videos when only the view-count request fails', async () => {
    const fetchImpl = async (url: string): Promise<Response> => {
      if (url.includes('/playlistItems')) {
        return jsonResponse({ items: [playlistItem('vidAAAAAAAA', '2026-02-01T00:00:00Z')] });
      }
      return new Response('nope', { status: 403 });
    };

    const client = new YoutubeChannelClient({
      fetchImpl,
      apiKey: 'test-key',
      maxRetries: 0,
      log: () => undefined
    });

    const feed = await client.fetchAll(CHANNEL_ID);

    expect(feed.videos.map((video) => video.id)).toEqual(['vidAAAAAAAA']);
    expect(feed.videos[0].views).toBeNull();
  });
});

describe('YouTube feed parsing', () => {  it('resolves a channel id from the channel page', () => {
    const html = '<script>{"externalId":"UCabcdefghijklmnopqrstuv","channelId":"UCabcdefghijklmnopqrstuv"}</script>';
    expect(resolveChannelIdFromHtml(html)).toBe(CHANNEL_ID);
    expect(resolveChannelIdFromHtml('<html></html>')).toBeNull();
  });

  it('parses titles, thumbnails, views and entities', () => {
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
      description: 'Line 1\nLine 2',
      publishedAt: '2026-01-02T10:00:00+00:00',
      thumbnail: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg',
      views: 1234,
      link: 'https://www.youtube.com/watch?v=abc123'
    });
  });
});
