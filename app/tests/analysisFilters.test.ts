import { describe, expect, it } from 'vitest';
import {
  countActiveAnalysisFilters,
  createDefaultAnalysisFilters,
  matchesAnalysisFilters
} from '../src/components/analysis/analysisFilters.js';
import { AnalysisVideo } from '../src/types/index.js';

function video(overrides: Partial<AnalysisVideo> = {}): AnalysisVideo {
  return {
    id: 'abc123def45',
    title: 'A video',
    publishedAt: '2025-01-01T00:00:00+00:00',
    thumbnail: 'https://i.ytimg.com/vi/abc123def45/mqdefault.jpg',
    link: 'https://www.youtube.com/watch?v=abc123def45',
    views: 1000,
    likes: 100,
    dislikes: 10,
    statsAt: 1_700_000_000_000,
    ...overrides
  };
}

describe('analysisFilters', () => {
  it('treats zero thresholds as no filter', () => {
    const filters = createDefaultAnalysisFilters();
    expect(countActiveAnalysisFilters(filters)).toBe(0);
    expect(matchesAnalysisFilters(filters, video({ views: null, likes: null, dislikes: null }))).toBe(true);
  });

  it('counts only positive thresholds', () => {
    expect(countActiveAnalysisFilters({ minViews: 100, minLikes: 0, maxDislikes: 5 })).toBe(2);
  });

  it('applies minimum views and likes', () => {
    const filters = { minViews: 1000, minLikes: 100, maxDislikes: 0 };
    expect(matchesAnalysisFilters(filters, video())).toBe(true);
    expect(matchesAnalysisFilters(filters, video({ views: 999 }))).toBe(false);
    expect(matchesAnalysisFilters(filters, video({ likes: 99 }))).toBe(false);
  });

  it('applies the maximum dislikes', () => {
    const filters = { minViews: 0, minLikes: 0, maxDislikes: 10 };
    expect(matchesAnalysisFilters(filters, video({ dislikes: 10 }))).toBe(true);
    expect(matchesAnalysisFilters(filters, video({ dislikes: 11 }))).toBe(false);
  });

  it('excludes videos without stats while a threshold is active', () => {
    const filters = { minViews: 1, minLikes: 0, maxDislikes: 0 };
    expect(matchesAnalysisFilters(filters, video({ views: null }))).toBe(false);
    expect(matchesAnalysisFilters({ minViews: 0, minLikes: 0, maxDislikes: 1 }, video({ dislikes: null }))).toBe(
      false
    );
  });
});
