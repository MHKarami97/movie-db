<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useCalendarStore } from '../stores/calendarStore.js';
import { jalaliMonthKey, parseJalaliMonthKey } from '../services/MonthRange.js';
import { PersianUtils } from '../services/PersianUtils.js';
import { usePageMeta } from '../services/SeoMeta.js';
import MonthNavigation from '../components/calendar/MonthNavigation.vue';
import MonthNavLinks from '../components/calendar/MonthNavLinks.vue';
import CalendarGrid from '../components/calendar/CalendarGrid.vue';
import MobileMonthGrid from '../components/calendar/MobileMonthGrid.vue';
import AgendaList from '../components/calendar/AgendaList.vue';
import MonthItemsList from '../components/calendar/MonthItemsList.vue';
import SvgIcon from '../components/common/SvgIcon.vue';

const route = useRoute();
const router = useRouter();
const calendarStore = useCalendarStore();

const isMonthRoute = computed(() => route.name === 'calendar-month');

function routeMonth(): { year: number; month: number } | null {
  const raw = route.params.month;
  return typeof raw === 'string' ? parseJalaliMonthKey(raw) : null;
}

/**
 * The URL is the source of truth for the visible month, so /calendar/1405-10
 * can be shared, prerendered and indexed as its own page.
 */
function applyRouteMonth(): void {
  const target = routeMonth();
  if (!target) {
    calendarStore.resetToToday();
    return;
  }
  calendarStore.setMonth(target.year, target.month);
}

onMounted(applyRouteMonth);
watch(() => route.params.month, applyRouteMonth);

// Month stepper clicks change store state only; keep the address bar in sync so
// the browser history, the shared link and the canonical stay meaningful.
// Only the month route does this: the home page must keep its own URL.
watch(
  () => [calendarStore.currentJy, calendarStore.currentJm] as const,
  ([jy, jm]) => {
    if (route.name !== 'calendar-month') return;
    const path = `/calendar/${jalaliMonthKey(jy, jm)}/`;
    if (route.path !== path) void router.replace(path);
  }
);

const monthTitle = computed(
  () => `فیلم‌ها و سریال‌های ${calendarStore.currentMonthName} ${PersianUtils.toPersianDigits(calendarStore.currentJy)} | تقویم اکران`
);

const monthDescription = computed(() => {
  const month = `${calendarStore.currentMonthName} ${PersianUtils.toPersianDigits(calendarStore.currentJy)}`;
  const count = calendarStore.monthItemsCount;
  if (count === 0) {
    return `تقویم اکران ${month}؛ در این ماه هنوز فیلم یا سریال تازه‌ای ثبت نشده است. ماه‌های دیگر را در آرشیو ببینید.`;
  }
  return `فهرست ${PersianUtils.toPersianDigits(count)} فیلم و سریال که در ${month} اکران یا منتشر می‌شوند، با تاریخ دقیق انتشار، ژانر و امتیاز IMDb.`;
});

usePageMeta(() => {
  if (!isMonthRoute.value) return null;
  const target = routeMonth();
  if (!target) return null;
  return {
    title: monthTitle.value,
    description: monthDescription.value,
    canonicalPath: `/calendar/${jalaliMonthKey(target.year, target.month)}/`,
    robots: 'index'
  };
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-base font-extrabold text-slate-100 sm:text-lg">
          تقویم اکران {{ calendarStore.currentMonthName }}
          <span class="text-amber-400">{{ PersianUtils.toPersianDigits(calendarStore.currentJy) }}</span>
        </h1>
        <p class="mt-1 text-[11px] text-slate-400 sm:text-xs">
          تاریخ اکران سینمایی، انتشار آنلاین و پخش قسمت‌های جدید فیلم‌ها و سریال‌ها
        </p>
      </div>
      <MonthNavLinks />
    </div>

    <MonthNavigation />
    <MobileMonthGrid />
    <CalendarGrid />
    <AgendaList />

    <!-- Visual divider: "selected day" and "whole month" are two separate sections. -->
    <div class="relative flex items-center gap-3 py-1" role="separator" aria-label="بخش همه عناوین ماه">
      <span class="h-px flex-1 bg-gradient-to-l from-transparent via-slate-700 to-transparent"></span>
      <span
        class="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-[10px] font-bold text-slate-400"
      >
        <SvgIcon name="calendar" size="11" class-name="text-amber-400" />
        <span>همه عناوین این ماه</span>
      </span>
      <span class="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700 to-transparent"></span>
    </div>

    <MonthItemsList />
  </div>
</template>
