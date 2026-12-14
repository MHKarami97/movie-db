import { DataRepository } from './DataRepository.js';
import { JalaliDateService } from './JalaliDateService.js';
import { ListRepository } from './ListRepository.js';
import { PollRepository } from './PollRepository.js';
import { WorkerClient } from './WorkerClient.js';
import { isFastConnection, shouldWarmImages, warmImages } from './ImageWarmup.js';

/**
 * Collects the image URLs of the screens a user is most likely to open next:
 * the calendar month they are browsing (and the neighbouring months), the poll
 * window, their saved lists, and the analysis thumbnails.
 *
 * The list is deliberately small and ordered by likelihood. Data files are a
 * few KB each and also warm the Service Worker data cache, so the next view can
 * render its text immediately instead of waiting for its JSON.
 */

const POSTER_LIST_SIZE = 'w185';
/** Title pages open on a w342 poster; warm a handful of the nearest titles. */
const POSTER_DETAIL_SIZE = 'w342';
const MAX_DETAIL_POSTERS = 16;
const MAX_ANALYSIS_THUMBNAILS = 30;
/** Current month first, then the tabs' own ranges (next month, then poll). */
const JALALI_MONTH_OFFSETS = [0, 1, -1, -2, -3] as const;

function shiftMonth(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  const index = jy * 12 + (jm - 1) + delta;
  return { jy: Math.floor(index / 12), jm: (index % 12) + 1 };
}

/** `YYYY-MM` keys for every Gregorian month a Jalali month touches. */
function gregorianMonthKeys(
  dateService: JalaliDateService,
  jy: number,
  jm: number
): string[] {
  const daysCount = dateService.getMonthGrid(jy, jm).filter((cell) => cell.isCurrentMonth).length;
  const first = dateService.toGregorian(jy, jm, 1);
  const last = dateService.toGregorian(jy, jm, daysCount);

  const keys: string[] = [];
  const cursor = new Date(first.gy, first.gm - 1, 1);
  const end = new Date(last.gy, last.gm - 1, 1);

  while (cursor <= end) {
    keys.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return keys;
}

export async function collectWarmupImageUrls(): Promise<string[]> {
  if (!shouldWarmImages()) return [];

  const dataRepo = new DataRepository();
  const dateService = new JalaliDateService();
  const workerClient = new WorkerClient();

  /** Insertion order is the priority order used by the warm-up queue. */
  const posterPaths = new Set<string>();
  const thumbnails = new Set<string>();
  const addPoster = (path: string | null | undefined): void => {
    if (path) posterPaths.add(path);
  };

  const today = dateService.toJalaali(new Date());
  const monthKeys: string[] = [];
  for (const offset of JALALI_MONTH_OFFSETS) {
    const { jy, jm } = shiftMonth(today.jy, today.jm, offset);
    for (const key of gregorianMonthKeys(dateService, jy, jm)) {
      if (!monthKeys.includes(key)) monthKeys.push(key);
    }
  }

  const months = await Promise.all(
    monthKeys.map((key) => dataRepo.getCalendarMonth(key).catch(() => []))
  );
  for (const item of months.flat()) addPoster(item.posterPath);

  // Locally saved rows are cheap to read (IndexedDB only, no network) and are
  // exactly what the poll and lists tabs show.
  try {
    for (const entry of await new PollRepository().getAll()) addPoster(entry.posterPath);
  } catch {
    // A blocked IndexedDB just means fewer warm images.
  }

  try {
    const listRepo = new ListRepository();
    const [favorites, customLists] = await Promise.all([
      listRepo.getFavorites(),
      listRepo.getCustomLists()
    ]);
    for (const favorite of favorites) addPoster(favorite.posterPath);
    for (const list of customLists) {
      for (const item of list.items) addPoster(item.posterPath);
    }
  } catch {
    // Same as above.
  }

  // Analysis thumbnails for the first channel, i.e. what the analysis tab
  // shows before the user switches tabs. The channel file is a few hundred KB,
  // so it is only fetched on a fast connection; on 3G the thumbnails follow the
  // first visit instead.
  if (isFastConnection()) {
    try {
      const index = await dataRepo.getAnalysisIndex();
      const slug = index?.channels[0]?.slug;
      if (slug) {
        const channel = await dataRepo.getAnalysisChannel(slug);
        for (const video of channel?.videos.slice(0, MAX_ANALYSIS_THUMBNAILS) ?? []) {
          if (video.id) thumbnails.add(workerClient.getYoutubeThumbnailUrl(video.id));
        }
      }
    } catch {
      // Analysis data is optional.
    }
  }

  const urls: string[] = [];
  const paths = Array.from(posterPaths);
  for (const path of paths) urls.push(workerClient.getImageUrl(POSTER_LIST_SIZE, path));
  for (const path of paths.slice(0, MAX_DETAIL_POSTERS)) {
    urls.push(workerClient.getImageUrl(POSTER_DETAIL_SIZE, path));
  }
  urls.push(...thumbnails);

  // Anything already painted on the current screen is being fetched by its own
  // <img> and will land in the Service Worker cache anyway.
  const rendered = renderedImageUrls();
  return urls.filter((url) => url.length > 0 && !rendered.has(url));
}

/** Absolute `src` / `currentSrc` of every image on the page right now. */
function renderedImageUrls(): Set<string> {
  const rendered = new Set<string>();
  for (const image of Array.from(document.images)) {
    if (image.currentSrc) rendered.add(image.currentSrc);
    if (image.src) rendered.add(image.src);
  }
  return rendered;
}

/** Schedules collection and warming as one background task. */
export async function warmUpcomingImages(): Promise<number> {
  const urls = await collectWarmupImageUrls();
  return warmImages(urls);
}
