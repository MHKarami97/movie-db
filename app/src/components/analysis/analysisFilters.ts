import { AnalysisVideo } from '../../types/index.js';

/** View/like thresholds applied to the analysis list. `0` means "no limit". */
export interface AnalysisFilters {
  minViews: number;
  minLikes: number;
  maxDislikes: number;
}

export function createDefaultAnalysisFilters(): AnalysisFilters {
  return { minViews: 0, minLikes: 0, maxDislikes: 0 };
}

export function countActiveAnalysisFilters(filters: AnalysisFilters): number {
  let count = 0;
  if (filters.minViews > 0) count++;
  if (filters.minLikes > 0) count++;
  if (filters.maxDislikes > 0) count++;
  return count;
}

/**
 * A video without stats is excluded while a positive threshold is active, so
 * the list never shows a video that might not match the filter.
 */
export function matchesAnalysisFilters(filters: AnalysisFilters, video: AnalysisVideo): boolean {
  if (filters.minViews > 0 && (video.views ?? -1) < filters.minViews) return false;
  if (filters.minLikes > 0 && (video.likes ?? -1) < filters.minLikes) return false;
  if (filters.maxDislikes > 0 && (video.dislikes == null || video.dislikes > filters.maxDislikes)) {
    return false;
  }
  return true;
}
