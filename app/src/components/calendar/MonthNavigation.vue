<script setup lang="ts">
import { ref } from 'vue';
import { useCalendarStore } from '../../stores/calendarStore.js';
import { useCalendarFilterStore } from '../../stores/calendarFilterStore.js';
import { useSettingsStore } from '../../stores/settingsStore.js';
import { SUPPORTED_REGIONS } from '../../config/regions.js';
import { MediaType } from '../../types/index.js';
import CalendarFilterDrawer from './CalendarFilterDrawer.vue';
import { PersianUtils } from '../../services/PersianUtils.js';
import SvgIcon from '../common/SvgIcon.vue';

const calendarStore = useCalendarStore();
const settingsStore = useSettingsStore();

const filterStore = useCalendarFilterStore();
const showFilters = ref(false);

const mediaTabs: ReadonlyArray<{ key: 'all' | MediaType; label: string; shortLabel: string }> = [
  { key: 'all', label: 'همه', shortLabel: 'همه' },
  { key: 'movie', label: 'فیلم‌ها', shortLabel: 'فیلم' },
  { key: 'tv', label: 'سریال‌ها', shortLabel: 'سریال' }
];
</script>

<template>
  <div
    class="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-3 sm:p-4 md:flex-row md:items-center md:justify-between md:gap-4"
  >
    <!-- Month Navigation Controls -->
    <div class="flex items-center justify-between gap-3 md:justify-start">
      <div class="flex items-center gap-1">
        <button
          type="button"
          @click="calendarStore.prevMonth()"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-800/60 text-slate-200 transition hover:bg-slate-700"
          aria-label="ماه قبل"
          title="ماه قبل"
        >
          <SvgIcon name="chevron-right" size="18" />
        </button>

        <button
          type="button"
          @click="calendarStore.nextMonth()"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-800/60 text-slate-200 transition hover:bg-slate-700"
          aria-label="ماه بعد"
          title="ماه بعد"
        >
          <SvgIcon name="chevron-left" size="18" />
        </button>
      </div>

      <div class="min-w-0 px-2 text-center md:text-start">
        <h2 class="flex items-center justify-center gap-2 text-lg font-bold text-slate-100 md:justify-start">
          <span>{{ calendarStore.currentMonthName }}</span>
          <span class="font-extrabold text-amber-400">
            {{ PersianUtils.toPersianDigits(calendarStore.currentJy) }}
          </span>
        </h2>
      </div>

      <button
        type="button"
        @click="calendarStore.goToday()"
        class="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
      >
        امروز
      </button>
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
        <div class="relative inline-flex shrink-0 items-center">
          <!-- Compact label on phones; full label + code from small screens up. -->
          <select
            v-model="settingsStore.selectedRegion"
            @change="settingsStore.setRegion(settingsStore.selectedRegion)"
            class="cursor-pointer appearance-none rounded-xl border border-slate-800 bg-slate-950 py-2 pl-7 pr-2 text-[11px] font-medium text-slate-200 focus:border-amber-500 focus:outline-none sm:hidden"
            aria-label="انتخاب منطقه اکران"
          >
            <option v-for="r in SUPPORTED_REGIONS" :key="r.code" :value="r.code">
              {{ r.label }}
            </option>
          </select>
          <select
            v-model="settingsStore.selectedRegion"
            @change="settingsStore.setRegion(settingsStore.selectedRegion)"
            class="hidden cursor-pointer appearance-none rounded-xl border border-slate-800 bg-slate-950 py-2 pl-8 pr-3.5 text-xs font-medium text-slate-200 focus:border-amber-500 focus:outline-none sm:block"
            aria-label="انتخاب منطقه اکران"
          >
            <option v-for="r in SUPPORTED_REGIONS" :key="r.code" :value="r.code">
              {{ r.label }} ({{ r.code }})
            </option>
          </select>
          <span class="pointer-events-none absolute left-2 text-slate-500 sm:left-2.5">
            <SvgIcon name="chevron-down" size="14" />
          </span>
        </div>
      </div>
    </div>

    <CalendarFilterDrawer :open="showFilters" @close="showFilters = false" />
  </div>
</template>
