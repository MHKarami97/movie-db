import { describe, it, expect } from 'vitest';
import {
  INVIDIOUS_BASE_URL,
  buildTrailerPlaylist,
  invidiousEmbedUrl,
  invidiousWatchUrl,
  trailerPagePath,
  videoTypeLabel,
  youtubeEmbedUrl,
  youtubeWatchUrl
} from '../src/services/TrailerCatalog.js';
import { VideoItem } from '../src/types/index.js';

const video = (key: string, type: string, extras: Partial<VideoItem> = {}): VideoItem => ({
  key,
  name: key,
  type,
  official: false,
  ...extras
});

describe('TrailerCatalog', () => {
  it('orders trailers before teasers and other extras', () => {
    const playlist = buildTrailerPlaylist([
      video('clip', 'Clip'),
      video('teaser', 'Teaser'),
      video('trailer', 'Trailer')
    ]);

    expect(playlist.map((item) => item.key)).toEqual(['trailer', 'teaser', 'clip']);
  });

  it('prefers official videos and newer dates within the same type', () => {
    const playlist = buildTrailerPlaylist([
      video('old', 'Trailer', { official: true, publishedAt: '2024-01-01' }),
      video('new', 'Trailer', { official: true, publishedAt: '2025-01-01' }),
      video('unofficial', 'Trailer', { official: false, publishedAt: '2026-01-01' })
    ]);

    expect(playlist.map((item) => item.key)).toEqual(['new', 'old', 'unofficial']);
  });

  it('removes duplicate keys and empty entries', () => {
    const playlist = buildTrailerPlaylist([
      video('same', 'Trailer'),
      video('same', 'Teaser'),
      video('', 'Trailer')
    ]);

    expect(playlist).toHaveLength(1);
    expect(playlist[0].type).toBe('Trailer');
  });

  it('builds title, YouTube and Invidious URLs', () => {
    // Trailing slash: GitHub Pages answers the slashless form with a 301, so the
    // in-app link must already point at the canonical directory URL.
    expect(trailerPagePath('movie', 693134, 'Way9Dexny3w')).toBe(
      '/trailer/movie/693134/Way9Dexny3w/'
    );
    expect(youtubeWatchUrl('Way9Dexny3w')).toBe('https://www.youtube.com/watch?v=Way9Dexny3w');
    expect(youtubeEmbedUrl('Way9Dexny3w')).toBe(
      'https://www.youtube.com/embed/Way9Dexny3w?rel=0'
    );
    // A fixed progressive quality keeps the player off the broken DASH proxy.
    expect(invidiousWatchUrl('Way9Dexny3w')).toBe(
      `${INVIDIOUS_BASE_URL}/watch?v=Way9Dexny3w&quality=medium`
    );
    expect(invidiousEmbedUrl('Way9Dexny3w')).toBe(
      `${INVIDIOUS_BASE_URL}/embed/Way9Dexny3w?quality=medium`
    );
  });

  it('labels known video types and falls back to the raw type', () => {
    expect(videoTypeLabel('Trailer')).toBe('تریلر');
    expect(videoTypeLabel('Behind the Scenes')).toBe('پشت صحنه');
    expect(videoTypeLabel('Unknown')).toBe('Unknown');
    expect(videoTypeLabel('')).toBe('ویدیو');
  });
});
