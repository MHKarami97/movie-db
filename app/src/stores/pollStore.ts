import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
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
    const safe: PollEntry = { ...entry, updatedAt: Date.now() };
    await repo.save(safe);
    const index = entries.value.findIndex(
      (item) => item.type === safe.type && item.id === safe.id
    );
    if (index >= 0) entries.value.splice(index, 1, safe);
    else entries.value.push(safe);
    return safe;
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
    getEntry,
    save,
    remove
  };
});
