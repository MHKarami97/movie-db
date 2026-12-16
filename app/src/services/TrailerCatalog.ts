import { MediaType, VideoItem } from '../types/index.js';

/**
 * Invidious mirror used as a YouTube alternative. YouTube is filtered from
 * Iran, so the same trailer can be opened (or embedded) through this instance.
 */
export const INVIDIOUS_BASE_URL = 'https://invidious.nerdvpn.de';

/**
 * The order in which videos are offered on a title's trailer page. Trailers
 * come first, then teasers and other extras, so "next" walks the useful clips
 * before behind-the-scenes material.
 */
const TYPE_PRIORITY: Record<string, number> = {
  Trailer: 0,
  Teaser: 1,
  Clip: 2,
  Featurette: 3
};

const TYPE_LABELS: Record<string, string> = {
  Trailer: 'تریلر',
  Teaser: 'تیزر',
  Clip: 'کلیپ',
  Featurette: 'پشت‌صحنه',
  'Behind the Scenes': 'پشت صحنه',
  Bloopers: 'اشتباهات',
  'Opening Credits': 'تیتراژ ابتدایی',
  Recap: 'خلاصه'
};

export function videoTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? (type || 'ویدیو');
}

function typePriority(video: VideoItem): number {
  return TYPE_PRIORITY[video.type] ?? 4;
}

/**
 * De-duplicates videos by YouTube key and orders them so the page's playlist
 * and its previous/next buttons are stable. Official videos win ties.
 */
export function buildTrailerPlaylist(videos: VideoItem[]): VideoItem[] {
  const seen = new Set<string>();
  const unique = videos.filter((video) => {
    if (!video.key || seen.has(video.key)) return false;
    seen.add(video.key);
    return true;
  });

  return unique.sort((a, b) => {
    const priority = typePriority(a) - typePriority(b);
    if (priority !== 0) return priority;

    const official = Number(!a.official) - Number(!b.official);
    if (official !== 0) return official;

    return (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
  });
}

export function trailerPagePath(type: MediaType, id: number, videoKey: string): string {
  return `/trailer/${type}/${id}/${encodeURIComponent(videoKey)}/`;
}

export function youtubeWatchUrl(videoKey: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoKey)}`;
}

export function youtubeEmbedUrl(videoKey: string): string {
  return `https://www.youtube.com/embed/${encodeURIComponent(videoKey)}?rel=0`;
}

/**
 * The mirror's DASH proxy answers the player's byte-range requests with the
 * whole file, so the DASH source never buffers: the page stays grey while only
 * the audio track is heard. Requesting one fixed progressive quality makes the
 * player use the muxed 360p MP4 (`itag=18`) instead of DASH, which carries
 * both picture and sound.
 */
const INVIDIOUS_QUALITY = 'medium';

export function invidiousWatchUrl(videoKey: string): string {
  return `${INVIDIOUS_BASE_URL}/watch?v=${encodeURIComponent(videoKey)}&quality=${INVIDIOUS_QUALITY}`;
}

export function invidiousEmbedUrl(videoKey: string): string {
  return `${INVIDIOUS_BASE_URL}/embed/${encodeURIComponent(videoKey)}?quality=${INVIDIOUS_QUALITY}`;
}
