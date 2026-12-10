import { defineStore } from 'pinia';
import { computed, reactive, watch } from 'vue';
import { JsonLocalStorage } from '../services/JsonLocalStorage.js';
import { CalendarItem, MediaType } from '../types/index.js';

export interface CalendarFilters {
  mediaType: 'all' | MediaType;
  genres: number[];
  language: string;
  country: string;
  providerId: number | null;
  releaseType: string;
  minRating: number;
  minVotes: number;
  hasTrailer: boolean;
  /** Trailer statistics thresholds (0 = no limit). */
  minTrailerViews: number;
  minTrailerLikes: number;
  maxTrailerDislikes: number;
  minTrailerRating: number;
  /** TMDB popularity of the title (0 = no limit). */
  minPopularity: number;
  /** OMDb / IMDb score, 0..10 (0 = no limit). */
  minImdbRating: number;
  /** Rotten Tomatoes Tomatometer, 0..100 (0 = no limit). */
  minRtScore: number;
  /** Metacritic Metascore, 0..100 (0 = no limit). */
  minMetascore: number;
}

const STORAGE_KEY = 'calendar_filters_v3';
const LEGACY_STORAGE_KEY = 'calendar_filters_v2';
const OLDEST_STORAGE_KEY = 'calendar_filters_v1';

export function createDefaultCalendarFilters(): CalendarFilters {
  return {
    mediaType: 'all',
    genres: [],
    language: '',
    country: '',
    providerId: null,
    releaseType: '',
    minRating: 0,
    minVotes: 0,
    // Trailers are the default view: most calendar users only care about
    // titles they can actually watch a preview for.
    hasTrailer: true,
    minTrailerViews: 0,
    minTrailerLikes: 0,
    maxTrailerDislikes: 0,
    minTrailerRating: 0,
    minPopularity: 0,
    minImdbRating: 0,
    minRtScore: 0,
    minMetascore: 0
  };
}

function toLimit(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function sanitizeCalendarFilters(raw: Partial<CalendarFilters> | null): CalendarFilters {
  const defaults = createDefaultCalendarFilters();
  if (!raw || typeof raw !== 'object') return defaults;

  return {
    mediaType: raw.mediaType === 'movie' || raw.mediaType === 'tv' ? raw.mediaType : 'all',
    genres: Array.isArray(raw.genres) ? raw.genres.filter((g) => typeof g === 'number') : [],
    language: typeof raw.language === 'string' ? raw.language : defaults.language,
    country: typeof raw.country === 'string' ? raw.country : defaults.country,
    providerId: typeof raw.providerId === 'number' ? raw.providerId : null,
    releaseType: typeof raw.releaseType === 'string' ? raw.releaseType : defaults.releaseType,
    minRating: toLimit(raw.minRating),
    minVotes: toLimit(raw.minVotes),
    hasTrailer: typeof raw.hasTrailer === 'boolean' ? raw.hasTrailer : defaults.hasTrailer,
    minTrailerViews: toLimit(raw.minTrailerViews),
    minTrailerLikes: toLimit(raw.minTrailerLikes),
    maxTrailerDislikes: toLimit(raw.maxTrailerDislikes),
    minTrailerRating: toLimit(raw.minTrailerRating),
    minPopularity: toLimit(raw.minPopularity),
    minImdbRating: toLimit(raw.minImdbRating),
    minRtScore: toLimit(raw.minRtScore),
    minMetascore: toLimit(raw.minMetascore)
  };
}

function loadStoredFilters(storage: JsonLocalStorage): CalendarFilters {
  const current = storage.read<Partial<CalendarFilters> | null>(STORAGE_KEY, null);
  if (current) return sanitizeCalendarFilters(current);

  const legacy = storage.read<Partial<CalendarFilters> | null>(LEGACY_STORAGE_KEY, null);
  if (legacy) return sanitizeCalendarFilters(legacy);

  // Filters saved before the default changed kept an explicit `false` for the
  // trailer switch. Preserve every other choice but let the new default apply.
  const oldest = storage.read<Partial<CalendarFilters> | null>(OLDEST_STORAGE_KEY, null);
  if (oldest) {
    return sanitizeCalendarFilters({
      ...oldest,
      hasTrailer: createDefaultCalendarFilters().hasTrailer
    });
  }

  return createDefaultCalendarFilters();
}

/**
 * Pure predicate used by the calendar store. Kept outside the Pinia store so
 * the filtering rules can be tested without a DOM or a browser storage.
 */
export function matchesCalendarFilters(filters: CalendarFilters, item: CalendarItem): boolean {
  if (filters.mediaType !== 'all' && item.type !== filters.mediaType) return false;
  if (item.rating < filters.minRating) return false;
  if (item.voteCount < filters.minVotes) return false;
  if (filters.genres.length > 0 && !filters.genres.some((g) => item.genreIds.includes(g))) return false;
  if (filters.language && item.originalLanguage !== filters.language) return false;
  if (filters.country && !(item.countries ?? []).includes(filters.country)) return false;
  if (filters.providerId !== null && !(item.providers ?? []).includes(filters.providerId)) return false;
  if (filters.releaseType && !item.releaseTypes.includes(filters.releaseType)) return false;
  if (filters.hasTrailer && !item.hasTrailer) return false;

  // Trailer statistics are only present for titles covered by the stats job.
  // A threshold above zero excludes items without statistics, which is the
  // honest behaviour: we cannot prove they meet the threshold.
  const trailer = item.trailer;
  if (filters.minTrailerViews > 0 && (!trailer || trailer.views < filters.minTrailerViews)) return false;
  if (filters.minTrailerLikes > 0 && (!trailer || trailer.likes < filters.minTrailerLikes)) return false;
  if (filters.maxTrailerDislikes > 0 && (!trailer || trailer.dislikes > filters.maxTrailerDislikes)) return false;
  if (filters.minTrailerRating > 0 && (!trailer || trailer.rating < filters.minTrailerRating)) return false;
  if (filters.minPopularity > 0 && (item.popularity ?? 0) < filters.minPopularity) return false;

  // External scores come from OMDb. A title without that data cannot prove it
  // meets a positive threshold, so it is excluded (same rule as trailer stats).
  if (filters.minImdbRating > 0 && (item.imdbRating ?? 0) < filters.minImdbRating) return false;
  if (filters.minRtScore > 0 && (item.rtScore ?? 0) < filters.minRtScore) return false;
  if (filters.minMetascore > 0 && (item.metascore ?? 0) < filters.minMetascore) return false;

  return true;
}

export const useCalendarFilterStore = defineStore('calendarFilter', () => {
  const storage = new JsonLocalStorage();
  const filters = reactive<CalendarFilters>(loadStoredFilters(storage));

  watch(filters, () => storage.write(STORAGE_KEY, filters), { deep: true });

  // The media type is a view tab, so it is not counted as an "attribute filter".
  const activeCount = computed<number>(() => {
    let count = 0;
    if (filters.genres.length > 0) count++;
    if (filters.language) count++;
    if (filters.country) count++;
    if (filters.providerId !== null) count++;
    if (filters.releaseType) count++;
    if (filters.minRating > 0) count++;
    if (filters.minVotes > 0) count++;
    if (filters.hasTrailer) count++;
    if (filters.minTrailerViews > 0) count++;
    if (filters.minTrailerLikes > 0) count++;
    if (filters.maxTrailerDislikes > 0) count++;
    if (filters.minTrailerRating > 0) count++;
    if (filters.minPopularity > 0) count++;
    if (filters.minImdbRating > 0) count++;
    if (filters.minRtScore > 0) count++;
    if (filters.minMetascore > 0) count++;
    return count;
  });

  const hasActiveFilters = computed<boolean>(() => activeCount.value > 0);

  function matches(item: CalendarItem): boolean {
    return matchesCalendarFilters(filters, item);
  }

  function toggleGenre(genreId: number): void {
    const index = filters.genres.indexOf(genreId);
    if (index >= 0) filters.genres.splice(index, 1);
    else filters.genres.push(genreId);
  }

  function reset(): void {
    const keepMediaType = filters.mediaType;
    // Clearing filters means showing everything, even though the first-run
    // default starts with the trailer switch on.
    Object.assign(filters, createDefaultCalendarFilters(), { mediaType: keepMediaType, hasTrailer: false });
  }

  return { filters, activeCount, hasActiveFilters, matches, toggleGenre, reset };
});
