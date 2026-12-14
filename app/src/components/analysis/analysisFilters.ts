import { AnalysisVideo } from '../../types/index.js';
import { PersianUtils } from '../../services/PersianUtils.js';

/** View/like/duration thresholds applied to the analysis list. `0` means "no limit". */
export interface AnalysisFilters {
  minViews: number;
  minLikes: number;
  maxDislikes: number;
  /** Shortest allowed length in seconds; `0` disables the limit. */
  minDuration: number;
  /** Longest allowed length in seconds; `0` disables the limit. */
  maxDuration: number;
}

export function createDefaultAnalysisFilters(): AnalysisFilters {
  return { minViews: 0, minLikes: 0, maxDislikes: 0, minDuration: 0, maxDuration: 0 };
}

export function countActiveAnalysisFilters(filters: AnalysisFilters): number {
  let count = 0;
  if (filters.minViews > 0) count++;
  if (filters.minLikes > 0) count++;
  if (filters.maxDislikes > 0) count++;
  if (filters.minDuration > 0) count++;
  if (filters.maxDuration > 0) count++;
  return count;
}

/**
 * A video without stats or length is excluded while a positive threshold is
 * active, so the list never shows a video that might not match the filter.
 */
export function matchesAnalysisFilters(filters: AnalysisFilters, video: AnalysisVideo): boolean {
  if (filters.minViews > 0 && (video.views ?? -1) < filters.minViews) return false;
  if (filters.minLikes > 0 && (video.likes ?? -1) < filters.minLikes) return false;
  if (filters.maxDislikes > 0 && (video.dislikes == null || video.dislikes > filters.maxDislikes)) {
    return false;
  }
  if (filters.minDuration > 0 && (video.duration ?? -1) < filters.minDuration) return false;
  if (filters.maxDuration > 0 && (video.duration == null || video.duration > filters.maxDuration)) {
    return false;
  }
  return true;
}

/** `90` → `۱ دقیقه و ۳۰ ثانیه`; `0` → `بدون محدودیت`. */
export function formatDurationLabel(seconds: number): string {
  if (seconds <= 0) return 'بدون محدودیت';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${PersianUtils.toPersianDigits(hours)} ساعت`);
  if (minutes > 0) parts.push(`${PersianUtils.toPersianDigits(minutes)} دقیقه`);
  if (secs > 0) parts.push(`${PersianUtils.toPersianDigits(secs)} ثانیه`);
  return parts.join(' و ');
}
