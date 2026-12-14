import { Context, Hono } from 'hono';
import { ALLOWED_YOUTUBE_THUMB_QUALITIES, WORKER_CONFIG } from '../config.js';
import { CORS_HEADERS, proxyImage } from '../imageProxy.js';

export const youtubeThumbRoute = new Hono();

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{6,20}$/;
const DEFAULT_QUALITY = 'mqdefault.jpg';

youtubeThumbRoute.options('/ytimg/*', () => {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, If-None-Match, Range',
      'Access-Control-Max-Age': '86400'
    }
  });
});

/**
 * Proxies a YouTube thumbnail through the Cloudflare edge cache.
 *
 * `i.ytimg.com` is not reachable from Iran, so the app requests thumbnails
 * here instead of loading them directly, exactly like TMDB posters.
 *
 * `GET /ytimg/:videoId` uses the default quality; `GET /ytimg/:videoId/:file`
 * selects one of the always-available thumbnail files.
 */
youtubeThumbRoute.get('/ytimg/:videoId', (c) => handleThumb(c, DEFAULT_QUALITY));
youtubeThumbRoute.get('/ytimg/:videoId/:file', (c) => handleThumb(c, c.req.param('file') ?? DEFAULT_QUALITY));

async function handleThumb(c: Context, file: string): Promise<Response> {
  const videoId = c.req.param('videoId') ?? '';

  if (!VIDEO_ID_REGEX.test(videoId)) {
    return c.text(`Invalid YouTube video id: '${videoId}'`, 400);
  }

  if (!ALLOWED_YOUTUBE_THUMB_QUALITIES.has(file)) {
    return c.text(
      `Invalid thumbnail quality: '${file}'. Allowed: ${Array.from(ALLOWED_YOUTUBE_THUMB_QUALITIES).join(', ')}`,
      400
    );
  }

  return proxyImage(c, {
    upstreamUrl: `${WORKER_CONFIG.youtubeThumbBaseUrl}/${videoId}/${file}`,
    etag: `"yt-${videoId}-${file}"`,
    cacheControl: `public, max-age=${WORKER_CONFIG.youtubeThumbCacheMaxAgeSeconds}`,
    notFoundMessage: 'Thumbnail not found on YouTube',
    notFoundCacheControl: `public, max-age=${WORKER_CONFIG.youtubeThumb404CacheMaxAgeSeconds}`
  });
}
