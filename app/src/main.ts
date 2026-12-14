import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router/index.js';
import { scheduleImageWarmup } from './services/ImageWarmup.js';
import { warmUpcomingImages } from './services/ImageWarmupSources.js';
import './style.css';

const LEGACY_CACHES = ['tmdb-image-cache', 'tmdb-image-cache-v2', 'yt-thumb-cache-v1'];

async function removeLegacyCaches(): Promise<void> {
  if (!('caches' in window)) return;
  await Promise.all(LEGACY_CACHES.map((name) => caches.delete(name)));
}

function addWorkerPreconnect(): void {
  const workerUrl = import.meta.env.VITE_WORKER_URL;
  if (!workerUrl) return;

  try {
    const origin = new URL(workerUrl).origin;
    for (const rel of ['preconnect', 'dns-prefetch'] as const) {
      const link = document.createElement('link');
      link.rel = rel;
      link.href = origin;
      // Images are requested with crossorigin="anonymous" (CORS mode). Without
      // a matching anonymous preconnect the browser opens a separate
      // connection for them, so the warm socket would be wasted and the first
      // posters would still pay for a fresh DNS + TLS handshake.
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
  } catch {
    // Ignore malformed worker URLs.
  }
}

/**
 * Register the service worker without the plugin's auto-update helper.
 *
 * The worker is generated with `skipWaiting: false` / `clientsClaim: false`
 * and there is no reload listener anywhere. When an update is installed we ask
 * the new worker to skip waiting, so it activates in the background. Because
 * it never claims existing clients, the page that is currently open keeps the
 * build it loaded, and the next full open/navigation is served by the new
 * worker. The user sees neither a prompt nor a reload.
 */
function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL || '/';

    void navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .then((registration) => {
        // On the very first install there is no controller and the worker
        // activates by itself, so there is nothing to stage.
        if (!navigator.serviceWorker.controller) return;

        const activateWaiting = (worker: ServiceWorker | null): void => {
          if (worker) worker.postMessage({ type: 'SKIP_WAITING' });
        };

        const watchInstallingWorker = (): void => {
          const installing = registration.installing;
          if (!installing) return;

          if (installing.state === 'installed') {
            activateWaiting(registration.waiting);
            return;
          }

          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed') {
              activateWaiting(registration.waiting);
            }
          });
        };

        // A worker installed on an earlier visit may still be waiting.
        activateWaiting(registration.waiting);
        watchInstallingWorker();
        registration.addEventListener('updatefound', watchInstallingWorker);
      })
      .catch(() => undefined);
  });
}

const app = createApp(App);

app.use(createPinia());
app.use(router);

addWorkerPreconnect();
app.mount('#app');

void removeLegacyCaches();
registerServiceWorker();
// Warm the posters and thumbnails of the screens behind the next tab tap while
// the browser is idle. Slow or data-saving connections are skipped inside.
scheduleImageWarmup(warmUpcomingImages);
