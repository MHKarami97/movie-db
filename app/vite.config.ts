import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';
import fs from 'node:fs';

// Ensure temporary files for workbox-build/tempy stay inside project workspace
const projectTmp = path.resolve(__dirname, '../.tmp');
if (!fs.existsSync(projectTmp)) {
  fs.mkdirSync(projectTmp, { recursive: true });
}
process.env.TMPDIR = projectTmp;
process.env.TEMP = projectTmp;
process.env.TMP = projectTmp;

// The CI workflow resolves a readable semver (v1.0.0, v1.0.1, ...) and passes
// it as APP_VERSION. Local builds fall back to the app package version so the
// settings screen always shows something meaningful.
const appPackage = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8')
) as { version?: string };
const appVersion = (process.env.APP_VERSION || appPackage.version || '0.0.0').trim();

export default defineConfig({
  base: process.env.VITE_BASE || '/',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion)
  },
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      // 'prompt' keeps a newly installed worker waiting instead of taking over
      // (and reloading) the page mid-session. `injectRegister: false` disables
      // the plugin's own registration script, which reloads on updates.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'تقویم سینما و سریال',
        short_name: 'سینما',
        description: 'تقویم جلالی انتشار فیلم‌ها و سریال‌های روز دنیا',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        dir: 'rtl',
        lang: 'fa-IR',
        icons: [
          {
            src: 'icons/icon-48.png',
            sizes: '48x48',
            type: 'image/png'
          },
          {
            src: 'icons/icon-72.png',
            sizes: '72x72',
            type: 'image/png'
          },
          {
            src: 'icons/icon-96.png',
            sizes: '96x96',
            type: 'image/png'
          },
          {
            src: 'icons/icon-144.png',
            sizes: '144x144',
            type: 'image/png'
          },
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ],
        shortcuts: [
          {
            name: 'تقویم انتشار',
            short_name: 'تقویم',
            description: 'مشاهده تقویم ماهانه و هفتگی فیلم‌ها و سریال‌ها',
            url: './',
            icons: [{ src: 'icons/icon-96.png', sizes: '96x96' }]
          },
          {
            name: 'جستجو و فیلتر',
            short_name: 'جستجو',
            description: 'جستجوی آفلاین و فیلترهای پیشرفته عناوین',
            url: './search',
            icons: [{ src: 'icons/icon-96.png', sizes: '96x96' }]
          },
          {
            name: 'لیست‌های شخصی',
            short_name: 'لیست‌ها',
            description: 'علاقه‌مندی‌ها و فیلم‌های نشان‌شده',
            url: './lists',
            icons: [{ src: 'icons/icon-96.png', sizes: '96x96' }]
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,json}'],
        // Never skip waiting or claim clients on install. The app sends a
        // SKIP_WAITING message once an update is ready, so activation is
        // controlled and existing pages are never taken over or reloaded.
        skipWaiting: false,
        clientsClaim: false,
        runtimeCaching: [
          {
            // Dedicated cache for the offline people dataset (index, genres and
            // the per-person shards). The people index is several MB and spans
            // hundreds of shards, so it gets its own budget instead of competing
            // with title data in the generic data cache.
            urlPattern: /.*\/data\/people\/.*\.json/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'tmdb-people-cache',
              cacheableResponse: {
                statuses: [200]
              },
              expiration: {
                maxEntries: 1500,
                maxAgeSeconds: 86400 * 30 // 30 days
              }
            }
          },
          {
            // StaleWhileRevalidate for data files on branch / deployment
            urlPattern: /.*\/data\/.*\.json/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'tmdb-data-cache',
              cacheableResponse: {
                statuses: [200]
              },
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 86400 * 7 // 7 days
              }
            }
          },
          {
            // CacheFirst for Worker image proxy (90 days immutable).
            // Images must be requested in CORS mode (crossorigin="anonymous")
            // so Workbox receives a real status 200 instead of an opaque
            // response (status 0), which CacheableResponse would refuse.
            urlPattern: /.*\/img\/(w45|w92|w154|w185|w300|w342|w500|w780|w1280|h632|original)\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tmdb-image-cache-v3',
              expiration: {
                maxEntries: 2000,
                maxAgeSeconds: 7776000, // 90 days
                purgeOnQuotaError: true
              },
              cacheableResponse: {
                statuses: [200]
              }
            }
          },
          {
            // CacheFirst for the Worker's YouTube thumbnail proxy. These are
            // cached for offline use just like TMDB posters; the worker holds
            // the authoritative 30-day edge copy.
            urlPattern: /.*\/ytimg\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'yt-thumb-cache-v2',
              expiration: {
                maxEntries: 1000,
                maxAgeSeconds: 2592000, // 30 days
                purgeOnQuotaError: true
              },
              cacheableResponse: {
                statuses: [200]
              }
            }
          },
          {
            // NetworkFirst with short timeout for Worker API calls
            urlPattern: /.*\/api\/(title|search|person|people).*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'tmdb-api-cache',
              networkTimeoutSeconds: 3,
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 86400
              }
            }
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-vue': ['vue', 'vue-router', 'pinia'],
          'vendor-search': ['minisearch', 'idb'],
          'vendor-calendar': ['jalaali-js']
        }
      }
    }
  }
});
