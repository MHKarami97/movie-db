import { describe, expect, it } from 'vitest';
import { BackupService } from '../src/services/BackupService.js';
import { readStoredProfile, writeStoredProfile } from '../src/services/ProfileStorage.js';
import { AnalysisEntry, CustomList, ListItemRecord, PollEntry } from '../src/types/index.js';

class FakeStorage {
  private readonly data = new Map<string, unknown>();

  public read<T>(key: string, fallback: T): T {
    return this.data.has(key) ? (this.data.get(key) as T) : fallback;
  }

  public write<T>(key: string, value: T): void {
    this.data.set(key, JSON.parse(JSON.stringify(value)));
  }
}

class FakeListRepository {
  public favorites: ListItemRecord[] = [];
  public lists: CustomList[] = [];
  public imported: string | null = null;

  public async getFavorites(): Promise<ListItemRecord[]> {
    return this.favorites;
  }

  public async getCustomLists(): Promise<CustomList[]> {
    return this.lists;
  }

  public async importBackup(jsonString: string): Promise<void> {
    this.imported = jsonString;
  }
}

class FakePollRepository {
  public entries: PollEntry[] = [];
  public imported: unknown = null;

  public async getAll(): Promise<PollEntry[]> {
    return this.entries;
  }

  public async importEntries(rawEntries: unknown): Promise<void> {
    this.imported = rawEntries;
  }
}

class FakeAnalysisRepository {
  public entries: AnalysisEntry[] = [];
  public imported: unknown = null;

  public async getAll(): Promise<AnalysisEntry[]> {
    return this.entries;
  }

  public async importEntries(rawEntries: unknown): Promise<void> {
    this.imported = rawEntries;
  }
}

function createService() {
  const storage = new FakeStorage();
  const listRepo = new FakeListRepository();
  const pollRepo = new FakePollRepository();
  const analysisRepo = new FakeAnalysisRepository();
  const service = new BackupService(
    listRepo as never,
    pollRepo as never,
    storage as never,
    analysisRepo as never
  );
  return { service, storage, listRepo, pollRepo, analysisRepo };
}

describe('BackupService', () => {
  it('exports a version 3 file with lists, poll entries, analysis marks and profile', async () => {
    const { service, listRepo, pollRepo, analysisRepo, storage } = createService();
    writeStoredProfile({ name: '  محمد  ' }, storage as never);
    listRepo.favorites = [{ type: 'movie', id: 1, addedAt: 10, watched: true }];
    pollRepo.entries = [
      {
        type: 'movie',
        id: 1,
        title: 'Test',
        posterPath: null,
        releaseDate: '2025-01-01',
        watched: true,
        rating: 4,
        comment: 'خوب بود',
        updatedAt: 20
      }
    ];
    analysisRepo.entries = [
      {
        channelSlug: 'filmbaz',
        videoId: 'abc123',
        title: 'Video',
        watched: true,
        rating: 5,
        updatedAt: 30
      }
    ];

    const parsed = JSON.parse(await service.exportBackup());

    expect(parsed.version).toBe(3);
    expect(parsed.profile.name).toBe('محمد');
    expect(parsed.favorites).toHaveLength(1);
    expect(parsed.pollEntries).toHaveLength(1);
    expect(parsed.analysisEntries).toHaveLength(1);
    expect(parsed.analysisEntries[0]).toMatchObject({ channelSlug: 'filmbaz', videoId: 'abc123', watched: true });
    expect(typeof parsed.exportedAt).toBe('string');
  });

  it('imports a version 3 file into lists, poll entries, analysis marks and profile', async () => {
    const { service, listRepo, pollRepo, analysisRepo, storage } = createService();

    await service.importBackup(
      JSON.stringify({
        version: 3,
        profile: { name: 'علی' },
        favorites: [],
        customLists: [],
        pollEntries: [{ type: 'movie', id: 5, rating: 3, watched: true }],
        analysisEntries: [{ channelSlug: 'filmbaz', videoId: 'abc123', watched: true, rating: 4 }]
      })
    );

    expect(listRepo.imported).toContain('"version":3');
    expect(pollRepo.imported).toHaveLength(1);
    expect(analysisRepo.imported).toHaveLength(1);
    expect(readStoredProfile(storage as never).name).toBe('علی');
  });

  it('imports a version 2 file into lists, poll entries and profile', async () => {
    const { service, listRepo, pollRepo, analysisRepo, storage } = createService();

    await service.importBackup(
      JSON.stringify({
        version: 2,
        profile: { name: 'علی' },
        favorites: [],
        customLists: [],
        pollEntries: [{ type: 'movie', id: 5, rating: 3, watched: true }]
      })
    );

    expect(listRepo.imported).toContain('"version":2');
    expect(pollRepo.imported).toHaveLength(1);
    expect(analysisRepo.imported).toBeNull();
    expect(readStoredProfile(storage as never).name).toBe('علی');
  });

  it('still accepts version 1 files without touching poll entries or profile', async () => {
    const { service, listRepo, pollRepo, analysisRepo, storage } = createService();

    await service.importBackup(
      JSON.stringify({ version: 1, favorites: [{ type: 'tv', id: 2 }], customLists: [] })
    );

    expect(listRepo.imported).toContain('"version":1');
    expect(pollRepo.imported).toBeNull();
    expect(analysisRepo.imported).toBeNull();
    expect(readStoredProfile(storage as never).name).toBe('');
  });

  it('rejects invalid files and malformed JSON', async () => {
    const { service } = createService();

    await expect(service.importBackup('{"version":9}')).rejects.toThrow(
      'فایل پشتیبان نامعتبر یا ناسازگار است.'
    );
    await expect(service.importBackup('not json')).rejects.toThrow(
      'فایل انتخاب‌شده یک JSON معتبر نیست.'
    );
  });
});

describe('ProfileStorage', () => {
  it('trims, caps and stores the name', () => {
    const storage = new FakeStorage();
    const longName = 'x'.repeat(90);

    const stored = writeStoredProfile({ name: longName }, storage as never);

    expect(stored.name).toHaveLength(60);
    expect(typeof stored.updatedAt).toBe('number');
    expect(readStoredProfile(storage as never).name).toHaveLength(60);
  });

  it('falls back to an empty profile for bad or missing values', () => {
    const storage = new FakeStorage();
    storage.write('user_profile_v1', { name: 42 });

    expect(readStoredProfile(storage as never).name).toBe('');
  });
});
