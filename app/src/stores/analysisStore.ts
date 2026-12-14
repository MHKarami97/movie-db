import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { AnalysisRepository, analysisEntryKey } from '../services/AnalysisRepository.js';
import { AnalysisEntry } from '../types/index.js';

export type AnalysisTarget = Pick<AnalysisEntry, 'videoId' | 'channelSlug' | 'title'>;

export const useAnalysisStore = defineStore('analysis', () => {
  const repo = new AnalysisRepository();

  const entries = ref<AnalysisEntry[]>([]);
  const loading = ref(false);

  const entriesByKey = computed<Map<string, AnalysisEntry>>(() => {
    const map = new Map<string, AnalysisEntry>();
    for (const entry of entries.value) {
      map.set(analysisEntryKey(entry.channelSlug, entry.videoId), entry);
    }
    return map;
  });

  const watchedCount = computed(() => entries.value.filter((entry) => entry.watched).length);
  const ratedCount = computed(() => entries.value.filter((entry) => entry.rating !== null).length);
  const averageRating = computed<number | null>(() => {
    const rated = entries.value.filter((entry) => entry.rating !== null);
    if (rated.length === 0) return null;
    const total = rated.reduce((sum, entry) => sum + (entry.rating ?? 0), 0);
    return Math.round((total / rated.length) * 10) / 10;
  });

  async function loadAll(): Promise<void> {
    loading.value = true;
    try {
      entries.value = await repo.getAll();
    } finally {
      loading.value = false;
    }
  }

  function getEntry(channelSlug: string, videoId: string): AnalysisEntry | undefined {
    return entriesByKey.value.get(analysisEntryKey(channelSlug, videoId));
  }

  async function save(entry: AnalysisEntry): Promise<AnalysisEntry> {
    const previous = getEntry(entry.channelSlug, entry.videoId);
    const watchedAt = !entry.watched ? undefined : previous?.watched ? previous.watchedAt : Date.now();
    const safe: AnalysisEntry = { ...entry, watchedAt, updatedAt: Date.now() };
    await repo.save(safe);

    const index = entries.value.findIndex(
      (item) => item.channelSlug === safe.channelSlug && item.videoId === safe.videoId
    );
    if (index >= 0) entries.value.splice(index, 1, safe);
    else entries.value.push(safe);
    return safe;
  }

  // Writes are serialized so quick successive taps never overwrite each other.
  let queue: Promise<unknown> = Promise.resolve();

  function patch(
    target: AnalysisTarget,
    changes: Partial<Pick<AnalysisEntry, 'watched' | 'rating'>>
  ): Promise<AnalysisEntry> {
    const task = queue.then(() => {
      const current = getEntry(target.channelSlug, target.videoId) ?? {
        ...target,
        watched: false,
        rating: null,
        updatedAt: 0
      };
      return save({ ...current, ...changes });
    });
    queue = task.catch(() => undefined);
    return task;
  }

  async function remove(channelSlug: string, videoId: string): Promise<void> {
    await repo.remove(channelSlug, videoId);
    entries.value = entries.value.filter(
      (entry) => !(entry.channelSlug === channelSlug && entry.videoId === videoId)
    );
  }

  let pending: Promise<void> | null = null;
  function ensureLoaded(): Promise<void> {
    return (pending ??= loadAll());
  }

  return {
    entries,
    loading,
    watchedCount,
    ratedCount,
    averageRating,
    loadAll,
    ensureLoaded,
    patch,
    getEntry,
    remove
  };
});
