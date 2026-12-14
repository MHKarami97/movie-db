import { ListRepository } from '../ListRepository.js';
import { PollRepository } from '../PollRepository.js';
import { WatchedRecord } from './types.js';

export interface IWatchedSource {
  getWatched(): Promise<WatchedRecord[]>;
}

export class PollWatchedSource implements IWatchedSource {
  constructor(private readonly repo = new PollRepository()) {}

  public async getWatched(): Promise<WatchedRecord[]> {
    const entries = await this.repo.getAll();
    return entries
      .filter((e) => e.watched)
      .map((e) => ({
        type: e.type,
        id: e.id,
        title: e.title,
        posterPath: e.posterPath,
        rating: e.rating,
        comment: e.comment,
        watchedAt: e.watchedAt ?? null
      }));
  }
}

export class FavoriteWatchedSource implements IWatchedSource {
  constructor(private readonly repo = new ListRepository()) {}

  public async getWatched(): Promise<WatchedRecord[]> {
    const items = await this.repo.getFavorites();
    return items
      .filter((i) => i.watched)
      .map((i) => ({
        type: i.type,
        id: i.id,
        title: i.title ?? '',
        posterPath: i.posterPath ?? null,
        rating: null,
        comment: '',
        watchedAt: null
      }));
  }
}

export class CompositeWatchedSource implements IWatchedSource {
  constructor(private readonly sources: IWatchedSource[]) {}

  /** Earlier sources win on duplicates. */
  public async getWatched(): Promise<WatchedRecord[]> {
    const results = await Promise.all(this.sources.map((s) => s.getWatched()));
    const unique = new Map<string, WatchedRecord>();
    for (const record of results.flat()) {
      const key = `${record.type}_${record.id}`;
      const existing = unique.get(key);
      if (!existing) unique.set(key, record);
      else existing.title ||= record.title;
    }
    return [...unique.values()];
  }
}
