import { describe, expect, it } from 'vitest';
import { DIMENSIONS } from '../src/services/report/dimensions.js';
import { ReportBuilder } from '../src/services/report/ReportBuilder.js';
import { WatchedTitle } from '../src/services/report/types.js';

const base = { id: 1, title: 'a', posterPath: null, comment: '', watchedAt: null, detail: null, lists: [], favorite: false };
const titles: WatchedTitle[] = [
  { ...base, type: 'movie', rating: 4 },
  { ...base, id: 2, type: 'tv', rating: null }
];

describe('ReportBuilder', () => {
  it('filters by tag, counts and averages', () => {
    expect(ReportBuilder.filter(titles, DIMENSIONS, { type: 'فیلم' })).toHaveLength(1);
    expect(ReportBuilder.count(titles, DIMENSIONS[0])).toHaveLength(2);
    expect(ReportBuilder.average(titles.map((t) => t.rating))).toBe(4);
  });
});
