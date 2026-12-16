<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCalendarStore } from '../../stores/calendarStore.js';
import { jalaliMonthKey, shiftJalaliMonth } from '../../services/MonthRange.js';
import { useCalendarFilterStore } from '../../stores/calendarFilterStore.js';
import { useSettingsStore } from '../../stores/settingsStore.js';
import { SUPPORTED_REGIONS } from '../../config/regions.js';
import { MediaType } from '../../types/index.js';
import CalendarFilterDrawer from './CalendarFilterDrawer.vue';
import { PersianUtils } from '../../services/PersianUtils.js';
import SvgIcon from '../common/SvgIcon.vue';
import SearchableDropdown from '../common/SearchableDropdown.vue';

const calendarStore = useCalendarStore();
const settingsStore = useSettingsStore();

const filterStore = useCalendarFilterStore();
const showFilters = ref(false);

const regionOptions = SUPPORTED_REGIONS.map((r) => ({
  value: r.code,
  label: r.label,
  hint: r.code,
  keywords: r.code
}));

function onRegionChange(value: string | number | null): void {
  if (typeof value === 'string') settingsStore.setRegion(value);
}

const mediaTabs: ReadonlyArray<{ key: 'all' | MediaType; label: string; shortLabel: string }> = [
  { key: 'all', label: 'همه', shortLabel: 'همه' },
  { key: 'movie', label: 'فیلم‌ها', shortLabel: 'فیلم' },
  { key: 'tv', label: 'سریال‌ها', shortLabel: 'سریال' }
];

/**
 * The month arrows are real links so the calendar can be walked month by month
 * by a crawler; the route change is what tells the store which month to show.
 */
const previousMonthPath = computed(() => {
  const previous = shiftJalaliMonth(calendarStore.currentJy, calendarStore.currentJm, -1);
  return `/calendar/${jalaliMonthKey(previous.year, previous.month)}/`;
});
const nextMonthPath = computed(() => {
  const next = shiftJalaliMonth(calendarStore.currentJy, calendarStore.currentJm, 1);
  return `/calendar/${jalaliMonthKey(next.year, next.month)}/`;
});
</script>

<template>
  <div
    class="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-3 sm:p-4 md:flex-row md:items-center md:justify-between md:gap-4"
  >
    <!-- Month Navigation Controls -->
    <div class="flex items-center justify-between gap-3 md:justify-start">
      <div class="flex items-center gap-1">
        <router-link
          :to="previousMonthPath"
          rel="prev"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-800/60 text-slate-200 transition hover:bg-slate-700"
          aria-label="ماه قبل"
          title="ماه قبل"
        >
          <SvgIcon name="chevron-right" size="18" />
        </router-link>

        <router-link
          :to="nextMonthPath"
          rel="next"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-800/60 text-slate-200 transition hover:bg-slate-700"
          aria-label="ماه بعد"
          title="ماه بعد"
        >
          <SvgIcon name="chevron-left" size="18" />
        </router-link>
      </div>

      <div class="min-w-0 px-2 text-center md:text-start">
        <h2 class="flex items-center justify-center gap-2 text-lg font-bold text-slate-100 md:justify-start">
          <span>{{ calendarStore.currentMonthName }}</span>
          <span class="font-extrabold text-amber-400">
            {{ PersianUtils.toPersianDigits(calendarStore.currentJy) }}
          </span>
        </h2>
      </div>

      <div class="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          @click="calendarStore.goToday()"
          class="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
        >
          امروز
        </button>

        <router-link
          to="/calendar/"
          class="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
        >
          آرشیو
        </router-link>
      </div>
    </div>

    <!-- Media tabs on their own row on phones, so the filter button never gets squeezed. -->
    <div class="flex flex-col gap-2 md:flex-row md:items-center md:gap-2.5">
      <div
        class="flex w-full rounded-xl border border-slate-800 bg-slate-950 p-1 text-[11px] md:w-auto md:flex-none md:text-xs"
        role="tablist"
      >
        <button
          v-for="tab in mediaTabs"
          :key="tab.key"
          type="button"
          role="tab"
          :aria-selected="filterStore.filters.mediaType === tab.key"
          @click="filterStore.filters.mediaType = tab.key"
          class="flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 font-medium transition md:flex-none md:px-3"
          :class="
            filterStore.filters.mediaType === tab.key
              ? 'bg-amber-500 font-bold text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          "
        >
          <span class="sm:hidden">{{ tab.shortLabel }}</span>
          <span class="hidden sm:inline">{{ tab.label }}</span>
        </button>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          @click="showFilters = true"
          class="inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 md:flex-none md:px-3.5"
          aria-label="فیلترها"
        >
          <SvgIcon name="filter" size="14" class-name="shrink-0 text-amber-400" />
          <span class="whitespace-nowrap">فیلترها</span>
          <span
            v-if="filterStore.activeCount > 0"
            class="shrink-0 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold leading-4 text-slate-950"
          >
            {{ PersianUtils.toPersianDigits(filterStore.activeCount) }}
          </span>
        </button>

        <!-- Region Selector -->
        <SearchableDropdown
          :model-value="settingsStore.selectedRegion"
          :options="regionOptions"
          :full-width="false"
          compact
          placeholder="منطقه"
          search-placeholder="جستجوی منطقه..."
          aria-label="انتخاب منطقه اکران"
          @update:model-value="onRegionChange"
        />
      </div>
    </div>

    <CalendarFilterDrawer :open="showFilters" @close="showFilters = false" />
  </div>
</template>
