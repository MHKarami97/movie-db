import { describe, expect, it } from 'vitest';
import {
  AnalysisFilters,
  countActiveAnalysisFilters,
  createDefaultAnalysisFilters,
  formatDurationLabel,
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
    duration: 600,
    views: 1000,
    likes: 100,
    dislikes: 10,
    statsAt: 1_700_000_000_000,
    ...overrides
  };
}

function filters(overrides: Partial<AnalysisFilters> = {}): AnalysisFilters {
  return { ...createDefaultAnalysisFilters(), ...overrides };
}

describe('analysisFilters', () => {
  it('treats zero thresholds as no filter', () => {
    expect(countActiveAnalysisFilters(createDefaultAnalysisFilters())).toBe(0);
    expect(
      matchesAnalysisFilters(filters(), video({ views: null, likes: null, dislikes: null, duration: null }))
    ).toBe(true);
  });

  it('counts only positive thresholds', () => {
    expect(countActiveAnalysisFilters(filters({ minViews: 100, maxDislikes: 5 }))).toBe(2);
    expect(countActiveAnalysisFilters(filters({ minDuration: 60, maxDuration: 3600 }))).toBe(2);
  });

  it('applies minimum views and likes', () => {
    const active = filters({ minViews: 1000, minLikes: 100 });
    expect(matchesAnalysisFilters(active, video())).toBe(true);
    expect(matchesAnalysisFilters(active, video({ views: 999 }))).toBe(false);
    expect(matchesAnalysisFilters(active, video({ likes: 99 }))).toBe(false);
  });

  it('applies the maximum dislikes', () => {
    const active = filters({ maxDislikes: 10 });
    expect(matchesAnalysisFilters(active, video({ dislikes: 10 }))).toBe(true);
    expect(matchesAnalysisFilters(active, video({ dislikes: 11 }))).toBe(false);
  });

  it('applies the minimum and maximum duration', () => {
    const active = filters({ minDuration: 300, maxDuration: 900 });
    expect(matchesAnalysisFilters(active, video({ duration: 600 }))).toBe(true);
    expect(matchesAnalysisFilters(active, video({ duration: 300 }))).toBe(true);
    expect(matchesAnalysisFilters(active, video({ duration: 900 }))).toBe(true);
    expect(matchesAnalysisFilters(active, video({ duration: 299 }))).toBe(false);
    expect(matchesAnalysisFilters(active, video({ duration: 901 }))).toBe(false);
  });

  it('excludes videos without stats or length while a threshold is active', () => {
    expect(matchesAnalysisFilters(filters({ minViews: 1 }), video({ views: null }))).toBe(false);
    expect(matchesAnalysisFilters(filters({ maxDislikes: 1 }), video({ dislikes: null }))).toBe(false);
    expect(matchesAnalysisFilters(filters({ minDuration: 1 }), video({ duration: null }))).toBe(false);
    expect(matchesAnalysisFilters(filters({ maxDuration: 1 }), video({ duration: null }))).toBe(false);
  });
});

describe('formatDurationLabel', () => {
  it('formats hours, minutes and seconds in Persian', () => {
    expect(formatDurationLabel(0)).toBe('بدون محدودیت');
    expect(formatDurationLabel(60)).toBe('۱ دقیقه');
    expect(formatDurationLabel(90)).toBe('۱ دقیقه و ۳۰ ثانیه');
    expect(formatDurationLabel(3600)).toBe('۱ ساعت');
    expect(formatDurationLabel(5400)).toBe('۱ ساعت و ۳۰ دقیقه');
  });
});
