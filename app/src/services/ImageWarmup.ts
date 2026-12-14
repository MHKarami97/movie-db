/**
 * Background image warm-up.
 *
 * Every <img> already loads on demand, but that leaves the next screen empty
 * for a moment on a slow link: the poster of the month you are about to open,
 * the thumbnail of the analysis list, the poll rows. This module fetches a
 * small, ordered list of image URLs while the browser is idle so those screens
 * paint from the Service Worker cache instead of the network.
 *
 * Rules that keep it from making the current page slower:
 * - it starts only after `load`, from an idle callback;
 * - it is skipped on `saveData` and on 2G/3G connections;
 * - at most two requests are in flight, each one at low priority;
 * - URLs already present in a Workbox image cache are not requested again;
 * - nothing is retried: a failure just leaves the image to load normally.
 */

/** Cache names created by the Workbox runtimeCaching rules in vite.config.ts. */
const IMAGE_CACHE_NAMES = ['tmdb-image-cache-v2', 'yt-thumb-cache-v1'] as const;

const DEFAULT_CONCURRENCY = 2;
const DEFAULT_LIMIT = 180;

interface ConnectionInfo {
  saveData?: boolean;
  effectiveType?: string;
}

function connectionInfo(): ConnectionInfo | undefined {
  return (navigator as Navigator & { connection?: ConnectionInfo }).connection;
}

/** False when the user asked to save data or the link is too weak for extras. */
export function shouldWarmImages(): boolean {
  const connection = connectionInfo();
  if (!connection) return true;
  if (connection.saveData) return false;
  if (!connection.effectiveType) return true;
  return !['slow-2g', '2g'].includes(connection.effectiveType);
}

/**
 * 3G is common on mobile, so it still gets a warm-up, only a much smaller one:
 * a few posters on the next tab are worth a second of background traffic, a
 * hundred are not.
 */
function connectionBudget(): { limit: number; concurrency: number } {
  const type = connectionInfo()?.effectiveType;
  if (type === '3g') return { limit: 40, concurrency: 1 };
  return { limit: DEFAULT_LIMIT, concurrency: DEFAULT_CONCURRENCY };
}

/** True on Wi-Fi/4G and when the browser reports nothing. */
export function isFastConnection(): boolean {
  const connection = connectionInfo();
  if (!connection) return true;
  return !connection.effectiveType || connection.effectiveType === '4g';
}

function nextIdle(): Promise<void> {
  return new Promise((resolve) => {
    const ric = (
      window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
      }
    ).requestIdleCallback;

    if (typeof ric === 'function') ric(() => resolve(), { timeout: 1200 });
    else setTimeout(resolve, 80);
  });
}

async function openImageCaches(): Promise<Cache[]> {
  if (!('caches' in window)) return [];

  const opened: Cache[] = [];
  for (const name of IMAGE_CACHE_NAMES) {
    try {
      if (await caches.has(name)) opened.push(await caches.open(name));
    } catch {
      // An unusable cache only costs a duplicate request, never correctness.
    }
  }
  return opened;
}

async function isAlreadyCached(cachesToCheck: Cache[], url: string): Promise<boolean> {
  for (const cache of cachesToCheck) {
    try {
      if (await cache.match(url)) return true;
    } catch {
      // Cross-origin keys can be rejected by some browsers; treat as a miss.
    }
  }
  return false;
}

export interface WarmupOptions {
  concurrency?: number;
  /** Upper bound on requests, so a long list cannot flood a slow link. */
  limit?: number;
}

/**
 * Fetches `urls` in the background, oldest requested first.
 * Returns how many images were actually downloaded.
 */
export async function warmImages(
  urls: readonly string[],
  options: WarmupOptions = {}
): Promise<number> {
  const budget = connectionBudget();
  const concurrency = Math.max(1, options.concurrency ?? budget.concurrency);
  const limit = Math.max(1, Math.min(options.limit ?? budget.limit, budget.limit));

  if (!shouldWarmImages()) return 0;

  const queue = Array.from(new Set(urls.filter((url) => url.length > 0))).slice(0, limit);
  if (queue.length === 0) return 0;

  const cachesToCheck = await openImageCaches();
  let cursor = 0;
  let warmed = 0;

  const consume = async (): Promise<void> => {
    while (cursor < queue.length) {
      const url = queue[cursor];
      cursor += 1;

      if (await isAlreadyCached(cachesToCheck, url)) continue;

      // Yield between requests so scrolling and taps stay responsive.
      await nextIdle();

      try {
        const response = await fetch(url, {
          mode: 'cors',
          credentials: 'omit',
          // Low priority keeps warm-up behind anything the user is looking at.
          priority: 'low'
        } as RequestInit & { priority?: 'low' | 'auto' | 'high' });

        if (!response.ok) continue;
        // Read the body to completion: the Service Worker caches a clone, and
        // cancelling early can truncate that stored copy.
        await response.arrayBuffer();
        warmed += 1;
      } catch {
        // Offline, blocked or aborted: the <img> will still request it.
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, consume));
  return warmed;
}

/**
 * Runs `task` once the current page has finished loading and the browser is
 * idle. Safe to call unconditionally; on slow links it resolves immediately.
 */
export function scheduleImageWarmup(task: () => Promise<unknown>, delayMs = 2500): void {
  const run = (): void => {
    try {
      void task().catch(() => undefined);
    } catch {
      // Warm-up must never surface an error to the user.
    }
  };

  const start = (): void => {
    const ric = (
      window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
      }
    ).requestIdleCallback;

    if (typeof ric === 'function') ric(run, { timeout: 5000 });
    else setTimeout(run, delayMs);
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
