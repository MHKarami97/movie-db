import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TrailerStatsJob } from '../src/services/TrailerStatsJob.js';
import { JsonStore } from '../src/storage/JsonStore.js';
import { StatsStore } from '../src/storage/StatsStore.js';
import { CalendarItem, TitleDetail, TrailerStatsEntry, TrailerStatsFile, VideoItem } from '../src/types.js';

const tempDirs: string[] = [];

function makeDataDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trailer-stats-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

class FakeClient {
  public calls: string[] = [];
  private readonly handler: (key: string) => Promise<unknown>;

  constructor(handler?: (key: string) => Promise<unknown>) {
    this.handler = handler ?? (async () => this.ok());
  }

  public isCircuitOpen(): boolean {
    return false;
  }

  public ok() {
    return { views: 1000, likes: 100, dislikes: 10, rating: 4.5, deleted: false, id: 'x' };
  }

  public async fetch(key: string) {
    this.calls.push(key);
    return this.handler(key);
  }
}

function trailer(key: string, name = 'Official Trailer'): VideoItem {
  return { key, name, type: 'Trailer', official: true, language: 'en', size: 1080 };
}

function title(id: number, type: 'movie' | 'tv', videos: VideoItem[]): TitleDetail {
  return {
    id,
    type,
    title: `Title ${id}`,
    originalTitle: `Title ${id}`,
    overview: '',
    tagline: '',
    runtime: 120,
    status: 'Released',
    genres: [],
    countries: [],
    languages: [{ code: 'en', name: 'English' }],
    companies: [],
    keywords: [],
    cast: [],
    videos,
    releaseDates: {},
    watchProviders: {},
    externalIds: {},
    translations: {},
    theatricalDate: null,
    digitalDate: '2026-12-20',
    gapDays: null,
    regionGaps: {},
    posterPath: null,
    backdropPath: null,
    rating: 0,
    voteCount: 0,
    fetchedAt: 0
  } as TitleDetail;
}

function calendarItem(id: number, type: 'movie' | 'tv', date: string): CalendarItem {
  return {
    id,
    type,
    title: `Title ${id}`,
    originalTitle: `Title ${id}`,
    date,
    releaseTypes: ['theatrical'],
    posterPath: null,
    rating: 0,
    voteCount: 0,
    genreIds: [],
    originalLanguage: 'en',
    countries: [],
    providers: [],
    hasTrailer: true
  };
}

function entry(key: string, overrides: Partial<TrailerStatsEntry> = {}): TrailerStatsEntry {
  return {
    key,
    name: 'Official Trailer',
    views: 100,
    likes: 10,
    dislikes: 1,
    rating: 4,
    deleted: false,
    statsAt: 0,
    failures: 0,
    ...overrides
  };
}

function file(entries: Record<string, TrailerStatsEntry>): TrailerStatsFile {
  return {
    generatedAt: new Date(0).toISOString(),
    window: { start: '2026-11-22', end: '2027-02-19' },
    counts: { attempted: 0, succeeded: 0, failed: 0, skipped: 0 },
    entries
  };
}

function seed(dataDir: string, items: CalendarItem[], titles: TitleDetail[]): void {
  const jsonStore = new JsonStore(dataDir);
  jsonStore.ensureDirectories();
  for (const t of titles) jsonStore.writeTitleDetail(t);
  jsonStore.writeCalendar(items);
}

const NOW = new Date('2026-12-10T08:00:00Z');

describe('TrailerStatsJob', () => {
  it('stores statistics for calendar titles in the window', async () => {
    const dataDir = makeDataDir();
    seed(
      dataDir,
      [calendarItem(1, 'movie', '2026-12-20'), calendarItem(2, 'tv', '2027-01-10')],
      [title(1, 'movie', [trailer('key-1')]), title(2, 'tv', [trailer('key-2')])]
    );

    const client = new FakeClient();
    const job = new TrailerStatsJob({ dataDir, now: NOW }, client as never);
    const result = await job.run();

    expect(result.written).toBe(true);
    expect(client.calls.sort()).toEqual(['key-1', 'key-2']);
    expect(result.file.entries['movie-1']).toMatchObject({
      key: 'key-1',
      views: 1000,
      likes: 100,
      dislikes: 10,
      rating: 4.5
    });
    expect(result.file.entries['tv-2']).toMatchObject({ key: 'key-2' });

    const onDisk = new StatsStore(dataDir).read();
    expect(onDisk?.entries['movie-1'].views).toBe(1000);
  });

  it('does not re-fetch entries newer than the TTL', async () => {
    const dataDir = makeDataDir();
    seed(dataDir, [calendarItem(1, 'movie', '2026-12-20')], [title(1, 'movie', [trailer('key-1')])]);

    const first = new FakeClient();
    await new TrailerStatsJob({ dataDir, now: NOW, ttlHours: 12 }, first as never).run();
    expect(first.calls).toHaveLength(1);

    const second = new FakeClient();
    await new TrailerStatsJob({ dataDir, now: new Date(NOW.getTime() + 3600_000), ttlHours: 12 }, second as never).run();
    expect(second.calls).toHaveLength(0);
  });

  it('keeps the previously stored trailer instead of switching keys', async () => {
    const dataDir = makeDataDir();
    seed(
      dataDir,
      [calendarItem(1, 'movie', '2026-12-20')],
      [title(1, 'movie', [trailer('better'), trailer('sticky', 'Old Trailer')])]
    );
    new StatsStore(dataDir).write(file({ 'movie-1': entry('sticky', { statsAt: 0 }) }));

    const client = new FakeClient();
    const result = await new TrailerStatsJob({ dataDir, now: NOW, ttlHours: 0 }, client as never).run();
    expect(client.calls).toEqual(['sticky']);
    expect(result.file.entries['movie-1'].key).toBe('sticky');
    // Views are monotonic for the same trailer.
    expect(result.file.entries['movie-1'].views).toBe(Math.max(100, 1000));
  });

  it('keeps old values when one request fails and still saves the others', async () => {
    const dataDir = makeDataDir();
    seed(
      dataDir,
      [calendarItem(1, 'movie', '2026-12-20'), calendarItem(2, 'movie', '2026-12-21')],
      [title(1, 'movie', [trailer('fails')]), title(2, 'movie', [trailer('works')])]
    );
    new StatsStore(dataDir).write(file({ 'movie-1': entry('fails', { views: 777 }) }));

    const client = new FakeClient(async (key) => {
      if (key === 'fails') throw new Error('boom');
      return { views: 10, likes: 1, dislikes: 0, rating: 5, deleted: false, id: key };
    });

    const result = await new TrailerStatsJob({ dataDir, now: NOW, ttlHours: 0 }, client as never).run();
    expect(result.failed).toBe(1);
    expect(result.file.entries['movie-1']).toMatchObject({ key: 'fails', views: 777, failures: 1 });
    expect(result.file.entries['movie-2']).toMatchObject({ key: 'works', views: 10 });
  });

  it('drops titles without a trailer and prunes entries outside the window', async () => {
    const dataDir = makeDataDir();
    seed(
      dataDir,
      [calendarItem(1, 'movie', '2026-12-20')],
      [title(1, 'movie', [{ key: 'clip', name: 'Clip', type: 'Clip', official: false }])]
    );
    new StatsStore(dataDir).write(file({ 'movie-9': entry('old') }));

    const result = await new TrailerStatsJob({ dataDir, now: NOW }, new FakeClient() as never).run();

    expect(result.file.entries['movie-1']).toBeUndefined();
    expect(result.file.entries['movie-9']).toBeUndefined();
  });

  it('does not write or fetch during a dry run', async () => {
    const dataDir = makeDataDir();
    seed(dataDir, [calendarItem(1, 'movie', '2026-12-20')], [title(1, 'movie', [trailer('key-1')])]);

    const client = new FakeClient();
    const result = await new TrailerStatsJob({ dataDir, now: NOW, dryRun: true }, client as never).run();

    expect(client.calls).toHaveLength(0);
    expect(result.written).toBe(false);
    expect(new StatsStore(dataDir).read()).toBeNull();
  });
});
