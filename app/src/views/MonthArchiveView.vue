<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { DataRepository } from '../services/DataRepository.js';
import { jalaliMonthsBetween, type JalaliMonth } from '../services/MonthRange.js';
import { JALALI_MONTH_NAMES } from '../services/JalaliDateService.js';
import { PersianUtils } from '../services/PersianUtils.js';
import SvgIcon from '../components/common/SvgIcon.vue';

/**
 * Monthly archive hub: every Jalali month of the data window as its own link.
 *
 * It exists so the monthly pages are reachable from a crawlable path instead of
 * only from the stateful month stepper.
 */

const dataRepo = new DataRepository();
const months = ref<JalaliMonth[]>([]);
const loading = ref(true);

onMounted(async () => {
  try {
    const meta = await dataRepo.getMeta();
    months.value = meta?.window ? jalaliMonthsBetween(meta.window.start, meta.window.end) : [];
  } finally {
    loading.value = false;
  }
});

/** Newest year first, months in calendar order inside each year. */
const years = computed(() => {
  const grouped = new Map<number, JalaliMonth[]>();
  for (const month of months.value) {
    const bucket = grouped.get(month.year);
    if (bucket) bucket.push(month);
    else grouped.set(month.year, [month]);
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, items]) => ({ year, months: items.sort((a, b) => a.month - b.month) }));
});
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-base font-extrabold text-slate-100 sm:text-lg">آرشیو تقویم اکران</h1>
        <p class="mt-1 text-[11px] text-slate-400 sm:text-xs">
          فیلم‌ها و سریال‌های هر ماه، به تفکیک سال و ماه جلالی
        </p>
      </div>
      <router-link
        to="/"
        class="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-amber-300 sm:text-xs"
      >
        <SvgIcon name="calendar" size="12" class-name="text-amber-400" />
        تقویم ماه جاری
      </router-link>
    </header>

    <div v-if="loading" class="space-y-3">
      <div class="h-8 w-32 animate-pulse rounded-lg bg-slate-800"></div>
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        <div v-for="i in 12" :key="i" class="h-10 animate-pulse rounded-lg bg-slate-900"></div>
      </div>
    </div>

    <section v-for="group in years" :key="group.year" class="space-y-3">
      <h2 class="flex items-center gap-2 text-sm font-bold text-slate-100">
        <span class="h-2 w-2 rounded-full bg-amber-400"></span>
        <span>{{ PersianUtils.toPersianDigits(group.year) }}</span>
      </h2>
      <ul class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        <li v-for="month in group.months" :key="month.key">
          <router-link
            :to="`/calendar/${month.key}/`"
            class="flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900/60 px-2 py-2 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300"
          >
            {{ JALALI_MONTH_NAMES[month.month - 1] }}
          </router-link>
        </li>
      </ul>
    </section>
  </div>
</template>
