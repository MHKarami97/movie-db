import { IDBPDatabase } from 'idb';
import { AnalysisEntry } from '../types/index.js';
import { openUserDatabase } from './UserDatabase.js';

interface AnalysisStoreItem extends AnalysisEntry {
  key: string; // `${channelSlug}_${videoId}`
}

export function analysisEntryKey(channelSlug: string, videoId: string): string {
  return `${channelSlug}_${videoId}`;
}

function sanitizeEntry(raw: Partial<AnalysisEntry>): AnalysisEntry | null {
  if (!raw || typeof raw.videoId !== 'string' || raw.videoId.trim() === '') return null;
  if (typeof raw.channelSlug !== 'string' || raw.channelSlug.trim() === '') return null;

  const rating =
    typeof raw.rating === 'number' && raw.rating >= 1 && raw.rating <= 5
      ? Math.round(raw.rating)
      : null;

  return {
    videoId: raw.videoId.trim(),
    channelSlug: raw.channelSlug.trim(),
    title: typeof raw.title === 'string' ? raw.title.slice(0, 300) : '',
    watched: Boolean(raw.watched),
    rating,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    watchedAt: typeof raw.watchedAt === 'number' ? raw.watchedAt : undefined
  };
}

/** Device-local seen/rating marks for analysis videos. Never uploaded. */
export class AnalysisRepository {
  private dbPromise: Promise<IDBPDatabase>;

  constructor() {
    this.dbPromise = openUserDatabase();
  }

  public async getAll(): Promise<AnalysisEntry[]> {
    const db = await this.dbPromise;
    const items = (await db.getAll('analysis_entries')) as AnalysisStoreItem[];
    return items.map(({ key: _key, ...entry }) => entry);
  }

  public async save(entry: AnalysisEntry): Promise<void> {
    const db = await this.dbPromise;
    const safe = sanitizeEntry(entry);
    if (!safe) return;
    await db.put('analysis_entries', {
      ...safe,
      key: analysisEntryKey(safe.channelSlug, safe.videoId)
    } satisfies AnalysisStoreItem);
  }

  public async remove(channelSlug: string, videoId: string): Promise<void> {
    const db = await this.dbPromise;
    await db.delete('analysis_entries', analysisEntryKey(channelSlug, videoId));
  }

  public async importEntries(rawEntries: unknown): Promise<void> {
    if (!Array.isArray(rawEntries)) return;

    const db = await this.dbPromise;
    const tx = db.transaction('analysis_entries', 'readwrite');
    for (const raw of rawEntries) {
      const safe = sanitizeEntry(raw as Partial<AnalysisEntry>);
      if (!safe) continue;
      await tx.objectStore('analysis_entries').put({
        ...safe,
        key: analysisEntryKey(safe.channelSlug, safe.videoId)
      } satisfies AnalysisStoreItem);
    }
    await tx.done;
  }
}
