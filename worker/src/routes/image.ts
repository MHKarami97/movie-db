import { Hono } from 'hono';
import { ALLOWED_IMAGE_SIZES, WORKER_CONFIG } from '../config.js';
import { CORS_HEADERS, hashString, proxyImage } from '../imageProxy.js';

export const imageRoute = new Hono();

const PATH_REGEX = /^\/[a-zA-Z0-9_\-\.]+\.(jpg|jpeg|png|webp|svg)$/i;

imageRoute.options('/img/:size/*', () => {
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

imageRoute.get('/img/:size/*', async (c) => {
  const size = c.req.param('size');
  const rawPath = c.req.path.replace(`/img/${size}`, '');
  const cleanPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

  if (!ALLOWED_IMAGE_SIZES.has(size)) {
    return c.text(`Invalid image size: '${size}'. Allowed: ${Array.from(ALLOWED_IMAGE_SIZES).join(', ')}`, 400);
  }

  if (!PATH_REGEX.test(cleanPath)) {
    return c.text(`Invalid image path format: '${cleanPath}'`, 400);
  }

  // TMDB image files are immutable for a given size/path, so a deterministic
  // ETag is safe. It lets browsers revalidate reloads with a cheap 304 (no
  // image bytes) instead of downloading every poster again.
  return proxyImage(c, {
    upstreamUrl: `${WORKER_CONFIG.tmdbImageBaseUrl}/${size}${cleanPath}`,
    etag: `"tmdb-${size}-${hashString(cleanPath)}"`,
    cacheControl: `public, max-age=${WORKER_CONFIG.imageCacheMaxAgeSeconds}, immutable`,
    notFoundMessage: 'Image not found on TMDB',
    notFoundCacheControl: `public, max-age=${WORKER_CONFIG.image404CacheMaxAgeSeconds}`
  });
});
