<script setup lang="ts">
import { computed } from 'vue';
import { useCalendarStore } from '../../stores/calendarStore.js';
import { jalaliMonthKey, shiftJalaliMonth } from '../../services/MonthRange.js';
import { JALALI_MONTH_NAMES } from '../../services/JalaliDateService.js';
import { PersianUtils } from '../../services/PersianUtils.js';

/**
 * Real links to the neighbouring months and to the archive.
 *
 * The month stepper in MonthNavigation changes state only, so these anchors are
 * what lets a crawler walk the calendar month by month.
 */

const calendarStore = useCalendarStore();

interface MonthRef {
  year: number;
  month: number;
}

const previousMonth = computed<MonthRef>(() =>
  shiftJalaliMonth(calendarStore.currentJy, calendarStore.currentJm, -1)
);
const nextMonth = computed<MonthRef>(() =>
  shiftJalaliMonth(calendarStore.currentJy, calendarStore.currentJm, 1)
);

function monthPath(month: MonthRef): string {
  return `/calendar/${jalaliMonthKey(month.year, month.month)}/`;
}

function monthLabel(month: MonthRef): string {
  return `${JALALI_MONTH_NAMES[month.month - 1]} ${PersianUtils.toPersianDigits(month.year)}`;
}

const linkClass =
  'rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 font-medium text-slate-300 transition hover:border-slate-700 hover:text-amber-300';
</script>

<template>
  <nav aria-label="تقویم ماه‌های دیگر" class="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs">
    <router-link :to="monthPath(previousMonth)" :class="linkClass" rel="prev">
      « {{ monthLabel(previousMonth) }}
    </router-link>
    <router-link :to="monthPath(nextMonth)" :class="linkClass" rel="next">
      {{ monthLabel(nextMonth) }} »
    </router-link>
    <router-link to="/calendar/" :class="[linkClass, 'text-amber-300/90']">آرشیو همه ماه‌ها</router-link>
  </nav>
</template>
