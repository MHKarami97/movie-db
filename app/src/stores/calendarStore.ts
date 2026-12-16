import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { JalaliDateService } from '../services/JalaliDateService.js';
import { DataRepository } from '../services/DataRepository.js';
import { CalendarDayCell } from '../services/interfaces.js';
import { CalendarItem } from '../types/index.js';
import { BayesianRatingScorer, IRatingScorer } from '../services/RatingScorer.js';
import { useCalendarFilterStore } from './calendarFilterStore.js';

/**
 * Calendar data contains one record per regional release date (US, GB, CN, AE),
 * so the same title can land on two nearby days of one month. Collapse those
 * records to a single entry per type/id in each month, keeping the earliest
 * date in that month. The month key function decides the month boundaries.
 */
export function dedupeCalendarItemsByMonth(
  items: CalendarItem[],
  monthKeyOf: (iso: string) => string
): CalendarItem[] {
  const map = new Map<string, CalendarItem>();
  for (const item of items) {
    const key = `${item.type}-${item.id}-${monthKeyOf(item.date)}`;
    const existing = map.get(key);
    if (!existing || item.date < existing.date) map.set(key, item);
  }
  return Array.from(map.values());
}

export const useCalendarStore = defineStore('calendar', () => {
  const dateService = new JalaliDateService();
  const dataRepo = new DataRepository();
  const ratingScorer: IRatingScorer = new BayesianRatingScorer();
  const filterStore = useCalendarFilterStore();

  const todayJalali = dateService.toJalaali(new Date());
  const currentJy = ref<number>(todayJalali.jy);
  const currentJm = ref<number>(todayJalali.jm);
  const selectedDayCell = ref<CalendarDayCell | null>(null);

  const items = ref<CalendarItem[]>([]);
  const loading = ref<boolean>(false);
  const statsAvailable = ref<boolean>(true);

  // Month grid of days
  const gridCells = computed<CalendarDayCell[]>(() => {
    return dateService.getMonthGrid(currentJy.value, currentJm.value);
  });

  // Current month name
  const currentMonthName = computed<string>(() => {
    return dateService.getMonthName(currentJm.value);
  });

  const priorMean = computed<number>(() => ratingScorer.estimatePriorMean(items.value));

  const visibleItems = computed<CalendarItem[]>(() => items.value.filter((item) => filterStore.matches(item)));

  // Items grouped by ISO date (YYYY-MM-DD); each day sorted by weighted rating, descending
  const itemsByDate = computed<Map<string, CalendarItem[]>>(() => {
    const grouped = new Map<string, CalendarItem[]>();
    for (const item of visibleItems.value) {
      const bucket = grouped.get(item.date);
      if (bucket) bucket.push(item);
      else grouped.set(item.date, [item]);
    }

    for (const [date, bucket] of grouped) {
      grouped.set(date, ratingScorer.sortDescending(bucket, priorMean.value));
    }
    return grouped;
  });

  // Selected day items
  const selectedDayItems = computed<CalendarItem[]>(() => {
    if (!selectedDayCell.value) return [];
    return itemsByDate.value.get(selectedDayCell.value.dateIso) || [];
  });

  // Every filtered item of the current Jalali month, grouped by its day.
  const monthItemsByDate = computed<Array<{ cell: CalendarDayCell; items: CalendarItem[] }>>(() => {
    const groups: Array<{ cell: CalendarDayCell; items: CalendarItem[] }> = [];

    for (const cell of gridCells.value) {
      if (!cell.isCurrentMonth) continue;
      const bucket = itemsByDate.value.get(cell.dateIso);
      if (bucket && bucket.length > 0) groups.push({ cell, items: bucket });
    }

    return groups;
  });

  const monthItemsCount = computed<number>(() =>
    monthItemsByDate.value.reduce((total, group) => total + group.items.length, 0)
  );

  async function loadMonthData() {
    loading.value = true;
    try {
      // Jalali month spans across 2 Gregorian months
      // Determine Gregorian range for 1st and last day of this Jalali month
      const daysCount = gridCells.value.filter((c) => c.isCurrentMonth).length;
      const gFirst = dateService.toGregorian(currentJy.value, currentJm.value, 1);
      const gLast = dateService.toGregorian(currentJy.value, currentJm.value, daysCount);

      const m1Key = `${gFirst.gy}-${String(gFirst.gm).padStart(2, '0')}`;
      const m2Key = `${gLast.gy}-${String(gLast.gm).padStart(2, '0')}`;

      const [items1, items2, stats] = await Promise.all([
        dataRepo.getCalendarMonth(m1Key),
        m1Key !== m2Key ? dataRepo.getCalendarMonth(m2Key) : Promise.resolve([]),
        dataRepo.getTrailerStats()
      ]);

      statsAvailable.value = stats !== null;
      const statsEntries = stats?.entries ?? {};

      // The data file contains one entry per regional release date, so the same
      // title can land on two nearby days in one month. Show it once per Jalali
      // month, on its earliest date in that month.
      const monthKeyOf = (iso: string): string => {
        const date = new Date(`${iso}T00:00:00`);
        const jalali = dateService.toJalaali(date);
        return `${jalali.jy}-${jalali.jm}`;
      };

      const map = dedupeCalendarItemsByMonth([...items1, ...items2], monthKeyOf);

      // Attach YouTube trailer statistics (a separate data file) to the items
      // so every filter/grouping below sees them as regular fields.
      items.value = map.map((item) => {
        const trailer = statsEntries[`${item.type}-${item.id}`];
        return trailer ? { ...item, trailer } : item;
      });

      // Set default selected day to today if in this month, otherwise 1st day of month
      const todayCell = gridCells.value.find((c) => c.isToday && c.isCurrentMonth);
      const firstCurrentCell = gridCells.value.find((c) => c.isCurrentMonth);
      selectedDayCell.value = todayCell || firstCurrentCell || null;
    } finally {
      loading.value = false;
    }
  }

  function nextMonth() {
    if (currentJm.value === 12) {
      currentJy.value++;
      currentJm.value = 1;
    } else {
      currentJm.value++;
    }
    loadMonthData();
  }

  function prevMonth() {
    if (currentJm.value === 1) {
      currentJy.value--;
      currentJm.value = 12;
    } else {
      currentJm.value--;
    }
    loadMonthData();
  }

  /** Jumps to a concrete Jalali month, used by the monthly archive URLs. */
  function setMonth(jy: number, jm: number) {
    currentJy.value = jy;
    currentJm.value = jm;
    selectedDayCell.value = null;
    loadMonthData();
  }

  function resetToToday() {
    const today = dateService.toJalaali(new Date());
    setMonth(today.jy, today.jm);
  }

  function goToday() {
    resetToToday();
  }

  function selectDay(cell: CalendarDayCell) {
    selectedDayCell.value = cell;
  }

  return {
    currentJy,
    currentJm,
    currentMonthName,
    visibleItems,
    gridCells,
    items,
    itemsByDate,
    selectedDayCell,
    selectedDayItems,
    monthItemsByDate,
    monthItemsCount,
    loading,
    statsAvailable,
    loadMonthData,
    nextMonth,
    prevMonth,
    setMonth,
    resetToToday,
    goToday,
    selectDay
  };
});
