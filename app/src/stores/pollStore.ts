import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { ListRepository } from '../services/ListRepository.js';
import { PollRepository } from '../services/PollRepository.js';
import { MediaType, PollEntry } from '../types/index.js';

function keyOf(type: MediaType, id: number): string {
  return `${type}_${id}`;
}

export const usePollStore = defineStore('poll', () => {
  const repo = new PollRepository();

  const entries = ref<PollEntry[]>([]);
  const loading = ref(false);

  const entriesByKey = computed<Map<string, PollEntry>>(() => {
    const map = new Map<string, PollEntry>();
    for (const entry of entries.value) {
      map.set(keyOf(entry.type, entry.id), entry);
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

  async function loadAll() {
    loading.value = true;
    try {
      entries.value = await repo.getAll();
    } finally {
      loading.value = false;
    }
  }

  function getEntry(type: MediaType, id: number): PollEntry | undefined {
    return entriesByKey.value.get(keyOf(type, id));
  }

  async function save(entry: PollEntry) {
    const previous = getEntry(entry.type, entry.id);
    const now = Date.now();
    const watchedAt = !entry.watched ? undefined : previous?.watched ? previous.watchedAt : now;
    const safe: PollEntry = { ...entry, watchedAt, updatedAt: now };
    await repo.save(safe);
    const index = entries.value.findIndex(
      (item) => item.type === safe.type && item.id === safe.id
    );
    if (index >= 0) entries.value.splice(index, 1, safe);
    else entries.value.push(safe);
    return safe;
  }

  let pending: Promise<void> | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  const lists = new ListRepository();

  function ensureLoaded(): Promise<void> {
    return (pending ??= loadAll());
  }

  /** Writes are serialized so quick successive edits never overwrite each other. */
  function patch(
    target: Pick<PollEntry, 'type' | 'id' | 'title' | 'posterPath' | 'releaseDate'>,
    changes: Partial<Pick<PollEntry, 'watched' | 'rating' | 'comment'>>
  ) {
    const task = queue.then(() => {
      const current = getEntry(target.type, target.id) ?? {
        ...target,
        watched: false,
        rating: null,
        comment: '',
        updatedAt: 0
      };
      return save({ ...current, ...changes });
    });
    queue = task.catch(() => undefined);
    return task;
  }

  /** Keeps the legacy favorite flag in step with the poll entry. */
  async function setWatched(target: Parameters<typeof patch>[0], watched: boolean) {
    await patch(target, { watched });
    const favorite = (await lists.getFavorites()).find((f) => f.type === target.type && f.id === target.id);
    if (favorite && favorite.watched !== watched) await lists.toggleWatched(target.type, target.id);
  }

  async function remove(type: MediaType, id: number) {
    await repo.remove(type, id);
    entries.value = entries.value.filter(
      (entry) => !(entry.type === type && entry.id === id)
    );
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
    setWatched,
    getEntry,
    save,
    remove
  };
});
