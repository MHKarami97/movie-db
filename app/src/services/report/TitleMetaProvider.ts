import { TitleDetail } from '../../types/index.js';
import { DataRepository } from '../DataRepository.js';
import { WorkerClient } from '../WorkerClient.js';
import { WatchedRecord } from './types.js';

const CONCURRENCY = 8;

/** Loads full title details with bounded concurrency and a session cache. */
export class TitleDetailProvider {
  private static readonly cache = new Map<string, TitleDetail>();

  constructor(
    private readonly data = new DataRepository(),
    private readonly worker = new WorkerClient()
  ) {}

  public async resolve(records: WatchedRecord[]): Promise<Map<string, TitleDetail>> {
    const cache = TitleDetailProvider.cache;
    const misses = records.filter((r) => !cache.has(`${r.type}_${r.id}`));

    for (let i = 0; i < misses.length; i += CONCURRENCY) {
      await Promise.all(
        misses.slice(i, i + CONCURRENCY).map(async ({ type, id }) => {
          try {
            const detail =
              (await this.data.getTitleDetail(type, id)) ?? (await this.worker.getTitleDetail(type, id));
            cache.set(`${type}_${id}`, detail);
          } catch {
            // The title stays in the report without details.
          }
        })
      );
    }
    return cache;
  }
}
