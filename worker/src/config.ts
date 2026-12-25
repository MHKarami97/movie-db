export interface WorkerBindings {
  TMDB_READ_TOKEN: string;
  ALLOWED_ORIGIN?: string;
}

// Officially documented TMDB image sizes from /configuration
export const ALLOWED_IMAGE_SIZES = new Set([
  'w45',
  'w92',
  'w154',
  'w185',
  'w300',
  'w342',
  'w500',
  'w780',
  'w1280',
  'h632',
  'original'
]);

// Standard YouTube thumbnail files that always exist for a video. Higher
// resolutions such as `maxresdefault.jpg` are skipped because they may be
// missing, which would leave a broken image.
export const ALLOWED_YOUTUBE_THUMB_QUALITIES = new Set([
  'default.jpg',
  'mqdefault.jpg',
  'hqdefault.jpg',
  'sddefault.jpg'
]);

export const WORKER_CONFIG = {
  tmdbApiBaseUrl: 'https://api.themoviedb.org/3',
  tmdbImageBaseUrl: 'https://image.tmdb.org/t/p',
  // YouTube thumbnail host (blocked in Iran, so it is proxied like TMDB images).
  youtubeThumbBaseUrl: 'https://i.ytimg.com/vi',
  imageCacheMaxAgeSeconds: 7776000, // 90 days (TMDB terms compliant)
  image404CacheMaxAgeSeconds: 300, // 5 minutes
  // Thumbnails can be replaced by the channel owner, so cache them shorter
  // than the immutable TMDB posters.
  youtubeThumbCacheMaxAgeSeconds: 2592000, // 30 days
  youtubeThumb404CacheMaxAgeSeconds: 300, // 5 minutes
  searchEdgeCacheSeconds: 300, // 5 minutes
  titleCacheMaxAgeSeconds: 2592000, // 30 days edge cache for out-of-window titles
  title404CacheMaxAgeSeconds: 300, // 5 minutes
  personCacheMaxAgeSeconds: 86400, // 1 day
  person404CacheMaxAgeSeconds: 300, // 5 minutes
  configuredRegions: ['US', 'GB', 'CN', 'AE']
};
