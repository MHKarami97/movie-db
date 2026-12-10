import { describe, expect, it } from 'vitest';
import { dedupeCalendarItemsByMonth } from '../src/stores/calendarStore.js';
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

/** Simple Gregorian month bucket; the real store passes a Jalali month key. */
const monthKeyOf = (iso: string): string => iso.slice(0, 7);

describe('dedupeCalendarItemsByMonth', () => {
  it('keeps one entry per title per month on its earliest date', () => {
    const result = dedupeCalendarItemsByMonth(
      [
        item({ id: 42, date: '2026-12-27' }),
        item({ id: 42, date: '2026-12-25' })
      ],
      monthKeyOf
    );

    expect(result).toHaveLength(1);
    expect(result[0].date).toBe('2026-12-25');
  });

  it('keeps separate entries when a title spans different months', () => {
    const result = dedupeCalendarItemsByMonth(
      [
        item({ id: 42, date: '2026-12-25' }),
        item({ id: 42, date: '2027-01-02' })
      ],
      monthKeyOf
    );

    expect(result).toHaveLength(2);
  });

  it('does not merge different titles or media types', () => {
    const result = dedupeCalendarItemsByMonth(
      [
        item({ id: 1, date: '2026-12-25' }),
        item({ id: 2, date: '2026-12-25' }),
        item({ id: 1, type: 'tv', date: '2026-12-25' })
      ],
      monthKeyOf
    );

    expect(result).toHaveLength(3);
  });
});
