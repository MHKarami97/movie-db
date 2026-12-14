import { IDBPDatabase } from 'idb';
import { MediaType, PollEntry } from '../types/index.js';
import { openUserDatabase } from './UserDatabase.js';

interface PollStoreItem extends PollEntry {
  key: string; // `${type}_${id}`
}

function entryKey(type: MediaType, id: number): string {
  return `${type}_${id}`;
}

function sanitizeEntry(raw: Partial<PollEntry>): PollEntry | null {
  if (!raw || (raw.type !== 'movie' && raw.type !== 'tv')) return null;
  if (typeof raw.id !== 'number' || !Number.isFinite(raw.id)) return null;

  const rating =
    typeof raw.rating === 'number' && raw.rating >= 1 && raw.rating <= 5
      ? Math.round(raw.rating)
      : null;

  return {
    type: raw.type,
    id: raw.id,
    title: typeof raw.title === 'string' ? raw.title : '',
    posterPath: typeof raw.posterPath === 'string' ? raw.posterPath : null,
    releaseDate: typeof raw.releaseDate === 'string' ? raw.releaseDate : '',
    watched: Boolean(raw.watched),
    rating,
    comment: typeof raw.comment === 'string' ? raw.comment.slice(0, 2000) : '',
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    watchedAt: typeof raw.watchedAt === 'number' ? raw.watchedAt : undefined
  };
}

export class PollRepository {
  private dbPromise: Promise<IDBPDatabase>;

  constructor() {
    this.dbPromise = openUserDatabase();
  }

  public async getAll(): Promise<PollEntry[]> {
    const db = await this.dbPromise;
    const items = (await db.getAll('poll_entries')) as PollStoreItem[];
    return items.map(({ key: _key, ...entry }) => entry);
  }

  public async save(entry: PollEntry): Promise<void> {
    const db = await this.dbPromise;
    const safe = sanitizeEntry(entry);
    if (!safe) return;
    await db.put('poll_entries', {
      ...safe,
      key: entryKey(safe.type, safe.id)
    } satisfies PollStoreItem);
  }

  public async remove(type: MediaType, id: number): Promise<void> {
    const db = await this.dbPromise;
    await db.delete('poll_entries', entryKey(type, id));
  }

  public async importEntries(rawEntries: unknown): Promise<void> {
    if (!Array.isArray(rawEntries)) return;

    const db = await this.dbPromise;
    const tx = db.transaction('poll_entries', 'readwrite');
    for (const raw of rawEntries) {
      const safe = sanitizeEntry(raw as Partial<PollEntry>);
      if (!safe) continue;
      await tx.objectStore('poll_entries').put({
        ...safe,
        key: entryKey(safe.type, safe.id)
      } satisfies PollStoreItem);
    }
    await tx.done;
  }
}
