import { PrimaryTrailer, VideoItem } from '../types.js';

/**
 * Video types that are never a movie/show trailer. TMDB also exposes clips,
 * featurettes, interviews and similar extras under the same `videos` list.
 */
const EXCLUDED_TYPES = new Set([
  'Clip',
  'Featurette',
  'Behind the Scenes',
  'Bloopers',
  'Recap',
  'Interview',
  'Opening Credits'
]);

/** Name patterns that mark a video as an extra rather than a trailer. */
const EXCLUDED_NAME_PATTERN =
  /(clip|featurette|behind[\s-]+the[\s-]+scenes|interview|reaction|bloopers|recap|opening[\s-]+credits|deleted[\s-]+scene|making[\s-]+of|first[\s-]+look|sneak[\s-]+peek)/i;

/**
 * Deterministic "main trailer" picker.
 *
 * TMDB returns an unordered, multi-language list of videos per title. Picking
 * the first item (what the UI used to do) is unstable: a list reorder silently
 * switches trailers and resets the stats. This selector scores every candidate
 * and breaks ties deterministically, so the same input always yields the same
 * trailer.
 */
export class TrailerSelector {
  public static select(
    videos: ReadonlyArray<VideoItem> | undefined | null,
    originalLanguage?: string
  ): PrimaryTrailer | null {
    if (!videos || videos.length === 0) return null;

    const candidates: Array<{ video: VideoItem; score: number }> = [];

    for (const video of videos) {
      const score = this.score(video, originalLanguage);
      if (score !== null) candidates.push({ video, score });
    }

    if (candidates.length === 0) return null;

    candidates.sort(
      (a, b) =>
        b.score - a.score ||
        // A main trailer is usually the most recent official upload.
        (b.video.publishedAt ?? '').localeCompare(a.video.publishedAt ?? '') ||
        a.video.key.localeCompare(b.video.key)
    );

    const best = candidates[0].video;
    return {
      key: best.key,
      name: best.name,
      type: best.type,
      official: best.official,
      language: best.language,
      size: best.size,
      publishedAt: best.publishedAt
    };
  }

  private static score(video: VideoItem, originalLanguage?: string): number | null {
    const type = (video.type ?? '').trim();
    const name = (video.name ?? '').toLowerCase();

    if (EXCLUDED_TYPES.has(type)) return null;
    if (EXCLUDED_NAME_PATTERN.test(name)) return null;

    let score = 0;

    if (type === 'Trailer') score += 100;
    else if (type === 'Teaser') score += 45;
    else score += name.includes('trailer') ? 80 : 10;

    if (video.official) score += 40;

    if (/official\s+(main\s+)?trailer/.test(name)) score += 30;
    else if (/main\s+trailer/.test(name)) score += 25;
    else if (/final\s+trailer/.test(name)) score += 20;
    else if (/teaser/.test(name)) score -= 10;

    if (/tv\s+spot/.test(name)) score -= 15;

    if (video.language) {
      if (originalLanguage && video.language === originalLanguage) score += 30;
      else if (video.language === 'en') score += 15;
      else if (originalLanguage) score -= 10;
    }

    if (video.size) {
      if (video.size >= 1080) score += 10;
      else if (video.size >= 720) score += 5;
    }

    return score;
  }
}
