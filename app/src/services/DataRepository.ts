import { IDataRepository } from './interfaces.js';
import {
  AnalysisChannelFile,
  AnalysisIndexFile,
  CalendarItem,
  FacetsData,
  KnownId,
  MediaType,
  MetaData,
  PersonDetail,
  PersonIndexFile,
  TitleDetail,
  TrailerStatsFile
} from '../types/index.js';

/** Person detail shards are grouped by floor(id / 10000) (see sync PeopleIndexBuilder). */
const PERSON_SHARD_SIZE = 10000;

export class DataRepository implements IDataRepository {
  private baseUrl: string;
  private trailerStatsPromise: Promise<TrailerStatsFile | null> | null = null;
  private peopleIndexPromise: Promise<PersonIndexFile | null> | null = null;
  private peopleGenresPromise: Promise<{ id: number; name: string }[]> | null = null;
  private personShardPromises = new Map<number, Promise<Record<number, PersonDetail> | null>>();

  constructor(baseUrl = import.meta.env.BASE_URL || '/') {
    const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    this.baseUrl = `${cleanBase}data`;
  }

  public async getMeta(): Promise<MetaData> {
    try {
      const res = await fetch(`${this.baseUrl}/meta.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as MetaData;
    } catch {
      // Dev fixture fallback
      return this.getFixtureMeta();
    }
  }

  public async getKnownIds(): Promise<KnownId[]> {
    try {
      const res = await fetch(`${this.baseUrl}/ids.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as KnownId[];
    } catch {
      return this.getFixtureKnownIds();
    }
  }

  public async getCalendarMonth(yearMonth: string): Promise<CalendarItem[]> {
    try {
      const res = await fetch(`${this.baseUrl}/calendar/${yearMonth}.json`);
      if (!res.ok) {
        if (res.status === 404) return [];
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as CalendarItem[];
    } catch {
      return this.getFixtureCalendar(yearMonth);
    }
  }

  public async getTitleDetail(type: MediaType, id: number): Promise<TitleDetail | null> {
    const bucket = Math.floor(id / 1000);
    try {
      const res = await fetch(`${this.baseUrl}/titles/${type}/${bucket}/${id}.json`);
      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as TitleDetail;
    } catch {
      return this.getFixtureTitleDetail(type, id);
    }
  }

  public async getSearchIndex(): Promise<string> {
    try {
      const res = await fetch(`${this.baseUrl}/search/index.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return JSON.stringify(data);
    } catch {
      return JSON.stringify(this.getFixtureSearchIndex());
    }
  }

  public async getFacets(): Promise<FacetsData> {
    try {
      const res = await fetch(`${this.baseUrl}/facets/filters.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as FacetsData;
    } catch {
      return this.getFixtureFacets();
    }
  }

  /**
   * Analysis data is written by the sync job as one JSON file per channel plus
   * a small index. Missing files are a normal state (the job may not have run
   * yet), so they return `null` instead of throwing.
   */
  public async getAnalysisIndex(): Promise<AnalysisIndexFile | null> {
    try {
      const res = await fetch(`${this.baseUrl}/analysis/channels.json`);
      if (!res.ok) return null;
      const data = (await res.json()) as AnalysisIndexFile;
      if (!data || !Array.isArray(data.channels)) return null;
      return data;
    } catch {
      return null;
    }
  }

  public async getAnalysisChannel(slug: string): Promise<AnalysisChannelFile | null> {
    try {
      const res = await fetch(`${this.baseUrl}/analysis/${encodeURIComponent(slug)}.json`);
      if (!res.ok) return null;
      const data = (await res.json()) as AnalysisChannelFile;
      if (!data || !data.channel || !Array.isArray(data.videos)) return null;
      return data;
    } catch {
      return null;
    }
  }

  public async getPeopleIndex(): Promise<PersonIndexFile | null> {
    if (!this.peopleIndexPromise) {
      this.peopleIndexPromise = this.fetchPeopleIndex().then((result) => {
        if (!result) this.peopleIndexPromise = null;
        return result;
      });
    }
    return this.peopleIndexPromise;
  }

  private async fetchPeopleIndex(): Promise<PersonIndexFile | null> {
    try {
      const res = await fetch(`${this.baseUrl}/people/index.json`);
      if (!res.ok) return null;
      const data = (await res.json()) as PersonIndexFile;
      if (!data || !Array.isArray(data.people)) return null;
      return data;
    } catch {
      return null;
    }
  }

  public async getPersonGenres(): Promise<{ id: number; name: string }[]> {
    if (!this.peopleGenresPromise) {
      this.peopleGenresPromise = this.fetchPersonGenres().then((result) => {
        if (!result) this.peopleGenresPromise = null;
        return result ?? [];
      });
    }
    return this.peopleGenresPromise;
  }

  private async fetchPersonGenres(): Promise<{ id: number; name: string }[] | null> {
    try {
      const res = await fetch(`${this.baseUrl}/people/genres.json`);
      if (!res.ok) return null;
      const data = (await res.json()) as { id: number; name: string }[];
      if (!Array.isArray(data)) return null;
      return data;
    } catch {
      return null;
    }
  }

  public async getPersonDetail(id: number): Promise<PersonDetail | null> {
    if (!Number.isInteger(id) || id <= 0) return null;
    const bucket = Math.floor(id / PERSON_SHARD_SIZE);
    let promise = this.personShardPromises.get(bucket);
    if (!promise) {
      promise = this.fetchPersonShard(bucket).then((shard) => {
        if (!shard) this.personShardPromises.delete(bucket);
        return shard;
      });
      this.personShardPromises.set(bucket, promise);
    }
    const shard = await promise;
    return shard ? shard[id] ?? null : null;
  }

  private async fetchPersonShard(bucket: number): Promise<Record<number, PersonDetail> | null> {
    try {
      const res = await fetch(`${this.baseUrl}/people/shards/${bucket}.json`);
      if (!res.ok) return null;
      const data = (await res.json()) as Record<number, PersonDetail>;
      if (!data || typeof data !== 'object') return null;
      return data;
    } catch {
      return null;
    }
  }

  /**
   * Trailer statistics live in a separate file because they come from a
   * different service and are refreshed independently. The promise is cached
   * for the session so month navigation does not re-download it; failures are
   * not cached so a later load can retry.
   */
  public async getTrailerStats(): Promise<TrailerStatsFile | null> {    if (!this.trailerStatsPromise) {
      this.trailerStatsPromise = this.fetchTrailerStats().then((result) => {
        if (!result) this.trailerStatsPromise = null;
        return result;
      });
    }
    return this.trailerStatsPromise;
  }

  private async fetchTrailerStats(): Promise<TrailerStatsFile | null> {
    try {
      const res = await fetch(`${this.baseUrl}/stats/trailers.json`);
      if (!res.ok) return this.getTrailerStatsFallback();
      const data = (await res.json()) as TrailerStatsFile;
      if (!data || typeof data !== 'object' || !data.entries || typeof data.entries !== 'object') {
        return this.getTrailerStatsFallback();
      }
      return data;
    } catch {
      return this.getTrailerStatsFallback();
    }
  }

  /**
   * Fixtures keep `npm run dev:app` useful without a data branch. They are
   * never used in a production build, where a missing file must remain
   * visible as "statistics unavailable".
   */
  private getTrailerStatsFallback(): TrailerStatsFile | null {
    return import.meta.env.DEV ? this.getFixtureTrailerStats() : null;
  }

  private getFixtureTrailerStats(): TrailerStatsFile {
    return {
      generatedAt: new Date().toISOString(),
      window: { start: '2025-01-01', end: '2025-04-30' },
      entries: {
        'movie-693134': {
          key: 'Way9Dexny3w',
          name: 'Dune: Part Two | Official Trailer',
          language: 'en',
          publishedAt: '2024-06-25',
          views: 42_500_000,
          likes: 312_000,
          dislikes: 9_800,
          rating: 3.9,
          deleted: false,
          statsAt: Date.now() - 2 * 3600 * 1000,
          failures: 0
        },
        'movie-939243': {
          key: 'qSu6i2iFMO0',
          name: 'Sonic the Hedgehog 3 | Official Trailer',
          language: 'en',
          publishedAt: '2024-11-25',
          views: 12_800_000,
          likes: 121_000,
          dislikes: 4_200,
          rating: 3.6,
          deleted: false,
          statsAt: Date.now() - 2 * 3600 * 1000,
          failures: 0
        }
      }
    };
  }

  // --- Offline Dev Fixtures ---
  private getFixtureMeta(): MetaData {
    return {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      counts: {
        movies: 3,
        tv: 2,
        totalTitles: 5,
        calendarItems: 5
      },
      window: {
        start: '2025-01-01',
        end: '2028-12-31'
      }
    };
  }

  private getFixtureKnownIds(): KnownId[] {
    return [
      { type: 'movie', id: 693134 },
      { type: 'movie', id: 939243 },
      { type: 'movie', id: 533535 },
      { type: 'tv', id: 94605 },
      { type: 'tv', id: 110492 }
    ];
  }

  private getFixtureCalendar(yearMonth: string): CalendarItem[] {
    const all: CalendarItem[] = [
      {
        id: 693134,
        type: 'movie',
        title: 'تل‌ماسه: بخش دوم',
        originalTitle: 'Dune: Part Two',
        date: `${yearMonth}-01`,
        releaseTypes: ['theatrical'],
        posterPath: '/8b8R8l88Qje9dn9OE8PY05Nxl1X.jpg',
        rating: 8.2,
        voteCount: 5400,
        popularity: 128.4,
        imdbRating: 8.5,
        rtScore: 92,
        metascore: 79,
        genreIds: [878, 12],
        originalLanguage: 'en',
        hasTrailer: true
      },
      {
        id: 939243,
        type: 'movie',
        title: 'سونیک ۳',
        originalTitle: 'Sonic the Hedgehog 3',
        date: `${yearMonth}-15`,
        releaseTypes: ['theatrical', 'digital'],
        posterPath: '/d8Ryb8AunYAuycVKDp5H9hXh3zR.jpg',
        rating: 7.8,
        voteCount: 1600,
        genreIds: [28, 35, 10751],
        originalLanguage: 'en',
        hasTrailer: true
      },
      {
        id: 94605,
        type: 'tv',
        title: 'تفکیک‌سازی (فصل دوم)',
        originalTitle: 'Severance',
        date: `${yearMonth}-17`,
        releaseTypes: ['tv'],
        posterPath: '/pG9f939z4L5x1eB9Vz08JcQx1Xy.jpg',
        rating: 8.6,
        voteCount: 2200,
        genreIds: [18, 9648, 878],
        originalLanguage: 'en',
        hasTrailer: true
      }
    ];
    return all;
  }

  private getFixtureTitleDetail(_type: MediaType, id: number): TitleDetail | null {
    if (id === 693134) {
      return {
        id: 693134,
        type: 'movie',
        title: 'تل‌ماسه: بخش دوم',
        originalTitle: 'Dune: Part Two',
        overview:
          'پل آتریدیس با چانی و فرمن‌ها متحد می‌شود در حالی که به دنبال انتقام از توطئه‌گرانی است که خانواده‌اش را نابود کردند...',
        tagline: 'رویاها از دل بیابان برمی‌خیزند',
        runtime: 166,
        status: 'Released',
        genres: [
          { id: 878, name: 'علمی تخیلی' },
          { id: 12, name: 'ماجراجویی' }
        ],
        countries: [{ code: 'US', name: 'ایالات متحده آمریکا' }],
        languages: [{ code: 'en', name: 'English' }],
        companies: [{ id: 923, name: 'Legendary Pictures', logoPath: '/5U252994.png' }],
        keywords: ['desert', 'prophecy', 'spice', 'sandworm'],
        cast: [
          { id: 1190668, name: 'Timothée Chalamet', character: 'Paul Atreides', profilePath: '/timothee.jpg' },
          { id: 505710, name: 'Zendaya', character: 'Chani', profilePath: '/zendaya.jpg' },
          { id: 934271, name: 'Rebecca Ferguson', character: 'Lady Jessica', profilePath: '/rebecca.jpg' }
        ],
        videos: [{ key: 'Way9Dexny3w', name: 'Official Trailer', type: 'Trailer', official: true, language: 'en', size: 1080 }],
        primaryTrailer: {
          key: 'Way9Dexny3w',
          name: 'Official Trailer',
          type: 'Trailer',
          official: true,
          language: 'en',
          size: 1080
        },
        releaseDates: {
          US: { theatrical: '2025-03-01', digital: '2025-04-16' },
          IR: { digital: '2025-04-16' }
        },
        watchProviders: {
          US: {
            link: 'https://tmdb.org/watch',
            flatrate: [{ id: 1899, name: 'Max', logoPath: '/max.jpg' }],
            rent: [{ id: 2, name: 'Apple TV', logoPath: '/apple.jpg' }],
            buy: [{ id: 3, name: 'Google Play', logoPath: '/google.jpg' }],
            free: [],
            ads: []
          }
        },
        externalIds: { imdbId: 'tt15239678' },
        translations: { faTitle: 'تل‌ماسه: بخش دوم' },
        theatricalDate: '2025-03-01',
        digitalDate: '2025-04-16',
        gapDays: 46,
        regionGaps: {
          US: { theatricalDate: '2025-03-01', digitalDate: '2025-04-16', gapDays: 46 }
        },
        posterPath: '/8b8R8l88Qje9dn9OE8PY05Nxl1X.jpg',
        backdropPath: '/xOMo8BRK7PfcJv9xY7MuG9CePPU.jpg',
        rating: 8.2,
        voteCount: 5400,
        popularity: 128.4,
        fetchedAt: Date.now(),
        omdb: {
          imdbId: 'tt15239678',
          rated: 'PG-13',
          runtimeMinutes: 166,
          genres: ['Action', 'Adventure', 'Drama'],
          director: 'Denis Villeneuve',
          writers: ['Denis Villeneuve', 'Jon Spaihts', 'Frank Herbert'],
          actors: ['Timothée Chalamet', 'Zendaya', 'Rebecca Ferguson'],
          awards: 'Won 2 Oscars. 73 wins & 175 nominations total',
          imdbRating: 8.5,
          imdbVotes: 560000,
          rtScore: 92,
          metascore: 79,
          boxOffice: '$282,144,358',
          fetchedAt: Date.now()
        },
        omdbCheckedAt: Date.now()
      };
    }
    return null;
  }

  private getFixtureSearchIndex(): any {
    return {
      index: {},
      documentCount: 0,
      nextId: 0,
      documentIds: {},
      fieldIds: {},
      fieldLength: {},
      averageFieldLength: {},
      storedFields: {}
    };
  }

  private getFixtureFacets(): FacetsData {
    return {
      titles: [
        {
          id: 693134,
          type: 'movie',
          year: 2025,
          rating: 8.2,
          voteCount: 5400,
          runtime: 166,
          genres: [878, 12],
          countries: ['US'],
          languages: ['en'],
          companies: [923],
          providers: [1899],
          hasTrailer: true,
          inCinemaNotOnline: false,
          status: 'Released',
          releaseTypes: ['theatrical', 'digital'],
          popularity: 128.4,
          imdbRating: 8.5,
          rtScore: 92,
          metascore: 79
        }
      ],
      dictionaries: {
        genres: [
          { id: 878, name: 'علمی تخیلی' },
          { id: 12, name: 'ماجراجویی' },
          { id: 28, name: 'اکشن' }
        ],
        countries: [{ code: 'US', name: 'ایالات متحده آمریکا' }],
        languages: [{ code: 'en', name: 'انگلیسی' }],
        companies: [{ id: 923, name: 'Legendary Pictures' }],
        providers: [{ id: 1899, name: 'Max', logoPath: '/max.jpg' }]
      }
    };
  }
}
