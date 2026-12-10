import { describe, expect, it } from 'vitest';
import {
  CalendarFilters,
  createDefaultCalendarFilters,
  matchesCalendarFilters,
  sanitizeCalendarFilters
} from '../src/stores/calendarFilterStore.js';
import { CalendarItem } from '../src/types/index.js';

function item(overrides: Partial<CalendarItem> = {}): CalendarItem {
  return {
    id: 1,
    type: 'movie',
    title: 'Title',
    originalTitle: 'Title',
    date: '2026-12-20',
    releaseTypes: ['theatrical'],
    posterPath: null,
    rating: 8,
    voteCount: 1000,
    genreIds: [28],
    originalLanguage: 'en',
    countries: ['US'],
    providers: [8],
    hasTrailer: true,
    ...overrides
  };
}

function filters(overrides: Partial<CalendarFilters> = {}): CalendarFilters {
  return {
    ...createDefaultCalendarFilters(),
    // The default hides titles without a trailer; most tests use items that
    // have one, so keep it on unless a test says otherwise.
    ...overrides
  };
}

describe('calendarFilterStore', () => {
  it('starts with the trailer switch on and no stats limits', () => {
    const defaults = createDefaultCalendarFilters();

    expect(defaults.hasTrailer).toBe(true);
    expect(defaults.minTrailerViews).toBe(0);
    expect(defaults.minTrailerLikes).toBe(0);
    expect(defaults.maxTrailerDislikes).toBe(0);
    expect(defaults.minTrailerRating).toBe(0);
    expect(defaults.minPopularity).toBe(0);
    expect(defaults.minImdbRating).toBe(0);
    expect(defaults.minRtScore).toBe(0);
    expect(defaults.minMetascore).toBe(0);
  });

  it('restores saved values so filters survive a page refresh', () => {
    const stored = {
      mediaType: 'tv',
      genres: [18],
      minRating: 7,
      minTrailerViews: 1000,
      minTrailerLikes: 500,
      maxTrailerDislikes: 100,
      minTrailerRating: 3.5,
      minPopularity: 25,
      minImdbRating: 7.5,
      minRtScore: 80,
      minMetascore: 70
    };

    const restored = sanitizeCalendarFilters(stored);

    expect(restored).toMatchObject(stored);
    expect(restored.hasTrailer).toBe(true);
    expect(restored.country).toBe('');
  });

  it('migrates filters saved by the previous version', () => {
    const restored = sanitizeCalendarFilters({
      mediaType: 'movie',
      genres: [28, 12],
      minRating: 6,
      minVotes: 50,
      hasTrailer: false
    });

    expect(restored).toMatchObject({ mediaType: 'movie', genres: [28, 12], minRating: 6, minVotes: 50 });
    expect(restored.hasTrailer).toBe(false);
    expect(restored.minTrailerViews).toBe(0);
  });

  it('discards invalid persisted values instead of trusting them', () => {
    const restored = sanitizeCalendarFilters({
      mediaType: 'podcast',
      genres: [28, 'x', null],
      minRating: -5,
      minPopularity: Number.NaN,
      maxTrailerDislikes: '100',
      minImdbRating: -1,
      minRtScore: Number.NaN,
      minMetascore: '80'
    } as never);

    expect(restored.mediaType).toBe('all');
    expect(restored.genres).toEqual([28]);
    expect(restored.minRating).toBe(0);
    expect(restored.minPopularity).toBe(0);
    expect(restored.maxTrailerDislikes).toBe(0);
    expect(restored.minImdbRating).toBe(0);
    expect(restored.minRtScore).toBe(0);
    expect(restored.minMetascore).toBe(0);
  });

  it('filters on trailer statistics only when a threshold is set', () => {
    const stats = {
      key: 'abc',
      name: 'Official Trailer',
      views: 5000,
      likes: 400,
      dislikes: 50,
      rating: 4.1,
      deleted: false,
      statsAt: 0,
      failures: 0
    };

    const withStats = item({ trailer: stats });
    const withoutStats = item({ trailer: undefined });

    expect(matchesCalendarFilters(filters(), withStats)).toBe(true);
    expect(matchesCalendarFilters(filters(), withoutStats)).toBe(true);

    // A title without statistics cannot prove it meets a positive threshold.
    expect(matchesCalendarFilters(filters({ minTrailerViews: 1000 }), withoutStats)).toBe(false);
    expect(matchesCalendarFilters(filters({ minTrailerViews: 1000 }), withStats)).toBe(true);
    expect(matchesCalendarFilters(filters({ minTrailerViews: 10_000 }), withStats)).toBe(false);

    expect(matchesCalendarFilters(filters({ minTrailerLikes: 500 }), withStats)).toBe(false);
    expect(matchesCalendarFilters(filters({ minTrailerLikes: 400 }), withStats)).toBe(true);

    // "Maximum dislikes" is an upper bound: lower is better.
    expect(matchesCalendarFilters(filters({ maxTrailerDislikes: 100 }), withStats)).toBe(true);
    expect(matchesCalendarFilters(filters({ maxTrailerDislikes: 49 }), withStats)).toBe(false);

    expect(matchesCalendarFilters(filters({ minTrailerRating: 4 }), withStats)).toBe(true);
    expect(matchesCalendarFilters(filters({ minTrailerRating: 4.5 }), withStats)).toBe(false);
  });

  it('filters on TMDB popularity and treats a missing value as zero', () => {
    expect(matchesCalendarFilters(filters({ minPopularity: 10 }), item({ popularity: 42.5 }))).toBe(true);
    expect(matchesCalendarFilters(filters({ minPopularity: 50 }), item({ popularity: 42.5 }))).toBe(false);
    expect(matchesCalendarFilters(filters({ minPopularity: 1 }), item({ popularity: undefined }))).toBe(false);
  });

  it('filters on OMDb scores and excludes titles without them', () => {
    const scored = item({ imdbRating: 8.5, rtScore: 92, metascore: 79 });
    const unscored = item({ imdbRating: undefined, rtScore: undefined, metascore: undefined });

    expect(matchesCalendarFilters(filters({ minImdbRating: 8 }), scored)).toBe(true);
    expect(matchesCalendarFilters(filters({ minImdbRating: 9 }), scored)).toBe(false);
    expect(matchesCalendarFilters(filters({ minRtScore: 90 }), scored)).toBe(true);
    expect(matchesCalendarFilters(filters({ minRtScore: 95 }), scored)).toBe(false);
    expect(matchesCalendarFilters(filters({ minMetascore: 80 }), scored)).toBe(false);
    expect(matchesCalendarFilters(filters({ minMetascore: 75 }), scored)).toBe(true);

    expect(matchesCalendarFilters(filters({ minImdbRating: 1 }), unscored)).toBe(false);
    expect(matchesCalendarFilters(filters({ minRtScore: 1 }), unscored)).toBe(false);
    expect(matchesCalendarFilters(filters({ minMetascore: 1 }), unscored)).toBe(false);
  });

  it('keeps the existing attribute filters working', () => {
    const item1 = item({ type: 'movie', rating: 8, voteCount: 1000, genreIds: [28], countries: ['US'], providers: [8] });

    expect(matchesCalendarFilters(filters({ mediaType: 'tv' }), item1)).toBe(false);
    expect(matchesCalendarFilters(filters({ minRating: 9 }), item1)).toBe(false);
    expect(matchesCalendarFilters(filters({ minVotes: 2000 }), item1)).toBe(false);
    expect(matchesCalendarFilters(filters({ genres: [18] }), item1)).toBe(false);
    expect(matchesCalendarFilters(filters({ country: 'IR' }), item1)).toBe(false);
    expect(matchesCalendarFilters(filters({ providerId: 9 }), item1)).toBe(false);
    expect(matchesCalendarFilters(filters({ releaseType: 'digital' }), item1)).toBe(false);
    expect(matchesCalendarFilters(filters({ hasTrailer: true }), item({ hasTrailer: false }))).toBe(false);
  });
});
