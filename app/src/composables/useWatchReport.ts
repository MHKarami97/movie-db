import { computed, onMounted, ref, shallowRef } from 'vue';
import { JalaliDateService } from '../services/JalaliDateService.js';
import { ListRepository } from '../services/ListRepository.js';
import { DIMENSIONS } from '../services/report/dimensions.js';
import { Filters, ReportBuilder } from '../services/report/ReportBuilder.js';
import { TitleDetailProvider } from '../services/report/TitleMetaProvider.js';
import { Bucket, WatchedTitle } from '../services/report/types.js';
import {
  CompositeWatchedSource,
  FavoriteWatchedSource,
  PollWatchedSource
} from '../services/report/WatchedSource.js';

export type Period = 'all' | 'year' | 'month';

export function useWatchReport() {
  const source = new CompositeWatchedSource([new PollWatchedSource(), new FavoriteWatchedSource()]);
  const provider = new TitleDetailProvider();
  const lists = new ListRepository();
  const dates = new JalaliDateService();

  const all = shallowRef<WatchedTitle[]>([]);
  const loading = ref(true);
  const failed = ref(false);
  const period = ref<Period>('all');
  const filters = ref<Filters>({});

  const titles = computed(() => {
    let start = 0;
    if (period.value !== 'all') {
      const { jy, jm } = dates.toJalaali(new Date());
      const { gy, gm, gd } = dates.toGregorian(jy, period.value === 'year' ? 1 : jm, 1);
      start = new Date(gy, gm - 1, gd).getTime();
    }
    const inPeriod = start ? all.value.filter((t) => (t.watchedAt ?? 0) >= start) : all.value;
    return ReportBuilder.filter(inPeriod, DIMENSIONS, filters.value);
  });

  const monthly = computed<Bucket[]>(() => {
    const { jy, jm } = dates.toJalaali(new Date());
    const current = jy * 12 + jm - 1;
    const counts = new Array<number>(12).fill(0);
    for (const { watchedAt } of titles.value) {
      if (!watchedAt) continue;
      const d = dates.toJalaali(new Date(watchedAt));
      const offset = current - (d.jy * 12 + d.jm - 1);
      if (offset >= 0 && offset < 12) counts[11 - offset]++;
    }
    return counts.map((count, i) => ({ label: dates.getMonthName(((current - 11 + i) % 12) + 1), count }));
  });

  function toggleFilter(key: string, value: string): void {
    const { [key]: current, ...rest } = filters.value;
    filters.value = current === value ? rest : { ...rest, [key]: value };
  }

  async function load(): Promise<void> {
    loading.value = true;
    failed.value = false;
    try {
      const [records, favorites, custom] = await Promise.all([
        source.getWatched(),
        lists.getFavorites(),
        lists.getCustomLists()
      ]);
      const details = await provider.resolve(records);
      const favoriteKeys = new Set(favorites.map((f) => `${f.type}_${f.id}`));

      all.value = records
        .map((r) => {
          const key = `${r.type}_${r.id}`;
          const detail = details.get(key) ?? null;
          return {
            ...r,
            title: r.title || detail?.title || detail?.originalTitle || '',
            detail,
            favorite: favoriteKeys.has(key),
            lists: custom.filter((l) => l.items.some((i) => `${i.type}_${i.id}` === key)).map((l) => l.name)
          };
        })
        .sort((a, b) => (b.watchedAt ?? 0) - (a.watchedAt ?? 0));
    } catch {
      failed.value = true;
    } finally {
      loading.value = false;
    }
  }

  onMounted(load);

  return { period, filters, titles, monthly, loading, failed, toggleFilter, load };
}
