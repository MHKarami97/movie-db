import { CONFIG } from '../config.js';
import { ITmdbClient } from '../client/TmdbClient.js';
import { KnownId, MediaType } from '../types.js';

export interface DateSlice {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface DiscoverResultPage {
  page: number;
  results: Array<{ id: number; popularity?: number }>;
  total_pages: number;
  total_results: number;
}

export interface DiscoveredTitle extends KnownId {
  popularity: number;
}

export class DiscoverService {
  private client: ITmdbClient;

  constructor(client: ITmdbClient) {
    this.client = client;
  }

  public generateMonthlySlices(windowStart: Date, windowEnd: Date): DateSlice[] {
    const slices: DateSlice[] = [];
    const current = new Date(windowStart.getFullYear(), windowStart.getMonth(), 1);

    while (current <= windowEnd) {
      const year = current.getFullYear();
      const month = current.getMonth();
      const firstDay = new Date(year, month, 1);
      const lastDay = new Date(year, month + 1, 0);

      slices.push({
        startDate: this.formatDate(firstDay),
        endDate: this.formatDate(lastDay)
      });

      current.setMonth(current.getMonth() + 1);
    }

    return slices;
  }

  public async discoverAllInWindow(windowStart: Date, windowEnd: Date): Promise<DiscoveredTitle[]> {
    const slices = this.generateMonthlySlices(windowStart, windowEnd);
    const discoveredMap = new Map<string, DiscoveredTitle>();

    for (const slice of slices) {
      for (const item of await this.discoverSliceWithSubdivision('movie', slice)) {
        const key = `movie-${item.id}`;
        const existing = discoveredMap.get(key);
        // Keep the highest popularity seen for the same title (a title can
        // appear in more than one overlapping slice).
        if (!existing || item.popularity > existing.popularity) {
          discoveredMap.set(key, { type: 'movie', id: item.id, popularity: item.popularity });
        }
      }

      for (const item of await this.discoverSliceWithSubdivision('tv', slice)) {
        const key = `tv-${item.id}`;
        const existing = discoveredMap.get(key);
        if (!existing || item.popularity > existing.popularity) {
          discoveredMap.set(key, { type: 'tv', id: item.id, popularity: item.popularity });
        }
      }
    }

    return Array.from(discoveredMap.values());
  }

  private async discoverSliceWithSubdivision(
    type: MediaType,
    slice: DateSlice
  ): Promise<Array<{ id: number; popularity: number }>> {
    const byId = new Map<number, number>();
    const collect = (results: Array<{ id: number; popularity?: number }> | undefined): void => {
      for (const r of results ?? []) {
        const popularity = typeof r.popularity === 'number' && Number.isFinite(r.popularity) ? r.popularity : 0;
        byId.set(r.id, Math.max(byId.get(r.id) ?? 0, popularity));
      }
    };

    const firstPage = await this.fetchDiscoverPage(type, slice, 1);
    collect(firstPage.results);

    const pagesToFetch = Math.min(firstPage.total_pages, CONFIG.maxPagesPerSlice);
    for (let page = 2; page <= pagesToFetch; page++) {
      const nextPage = await this.fetchDiscoverPage(type, slice, page);
      collect(nextPage.results);
    }

    return Array.from(byId, ([id, popularity]) => ({ id, popularity }));
  }

  private async fetchDiscoverPage(
    type: MediaType,
    slice: DateSlice,
    page: number
  ): Promise<DiscoverResultPage> {
    const endpoint = type === 'movie' ? '/discover/movie' : '/discover/tv';
    const todayStr = this.formatDate(new Date());
    const isPastSlice = slice.endDate < todayStr;

    const params: Record<string, string | number> = {
      page,
      include_adult: 'false',
      sort_by: 'popularity.desc'
    };

    if (CONFIG.minPopularity > 0) {
      params['popularity.gte'] = CONFIG.minPopularity;
    }

    if (type === 'movie') {
      params['primary_release_date.gte'] = slice.startDate;
      params['primary_release_date.lte'] = slice.endDate;
      if (CONFIG.minMovieRuntimeMinutes > 0) {
        params['with_runtime.gte'] = CONFIG.minMovieRuntimeMinutes;
      }
      if (isPastSlice && CONFIG.minVoteCountPast > 0) {
        params['vote_count.gte'] = CONFIG.minVoteCountPast;
      }
    } else {
      params['air_date.gte'] = slice.startDate;
      params['air_date.lte'] = slice.endDate;
      if (isPastSlice && CONFIG.minVoteCountPast > 0) {
        params['vote_count.gte'] = CONFIG.minVoteCountPast;
      }
    }

    return await this.client.get<DiscoverResultPage>(endpoint, params);
  }

  private formatDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private getMidpointDate(start: string, end: string): string {
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    const mid = new Date((s + e) / 2);
    return this.formatDate(mid);
  }

  private addDays(dateStr: string, days: number): string {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + days);
    return this.formatDate(d);
  }
}
