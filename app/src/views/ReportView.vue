<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ChartCard from '../components/report/ChartCard.vue';
import MonthlyChart from '../components/report/MonthlyChart.vue';
import EmptyState from '../components/common/EmptyState.vue';
import SvgIcon from '../components/common/SvgIcon.vue';
import { useInfiniteScroll } from '../composables/useInfiniteScroll.js';
import { Period, useWatchReport } from '../composables/useWatchReport.js';
import { PersianUtils } from '../services/PersianUtils.js';
import { DIMENSIONS } from '../services/report/dimensions.js';
import { ReportBuilder } from '../services/report/ReportBuilder.js';

const { period, filters, titles, monthly, loading, failed, toggleFilter, load } = useWatchReport();
const showList = ref(false);
// Scrolling only pages while the list is open, so it always starts at 20 items.
const { visibleCount, reset } = useInfiniteScroll(() => (showList.value ? titles.value.length : 0), 20);
const visible = computed(() => titles.value.slice(0, visibleCount.value));
watch([period, filters], () => reset());
watch(showList, (open) => {
  if (open) reset();
});

const periods: { key: Period; label: string }[] = [
  { key: 'all', label: 'همه' },
  { key: 'year', label: 'امسال' },
  { key: 'month', label: 'این ماه' }
];

const fa = (v: number | string | null | undefined) => PersianUtils.toPersianDigits(v ?? '-');
const hours = (m: number) => fa(`${Math.floor(m / 60)} ساعت و ${m % 60} دقیقه`);

const charts = computed(() =>
  DIMENSIONS.map((d) => ({ ...d, items: ReportBuilder.count(titles.value, d) })).filter((c) => c.items.length)
);

const cards = computed(() => {
  const list = titles.value;
  const movies = list.filter((t) => t.type === 'movie');
  const timed = movies.filter((t) => t.detail?.runtime);
  const byRuntime = [...timed].sort((a, b) => b.detail!.runtime! - a.detail!.runtime!);
  const minutes = ReportBuilder.movieMinutes(list);
  const avg = ReportBuilder.average;
  const gaps = list.map((t) => {
    const release = t.detail?.theatricalDate ?? t.detail?.digitalDate;
    return t.watchedAt && release ? Math.round((t.watchedAt - Date.parse(release)) / 86_400_000) : null;
  });

  return [
    ['فیلم', fa(movies.length)],
    ['سریال', fa(list.length - movies.length)],
    ['زمان تماشای فیلم', hours(minutes)],
    ['میانگین مدت', hours(timed.length ? Math.round(minutes / timed.length) : 0)],
    ['طولانی‌ترین', byRuntime[0]?.title ?? '-'],
    ['کوتاه‌ترین', byRuntime.at(-1)?.title ?? '-'],
    ['میانگین امتیاز من', fa(avg(list.map((t) => t.rating)))],
    ['دارای نظر', fa(list.filter((t) => t.comment.trim()).length)],
    ['میانگین IMDb', fa(avg(list.map((t) => t.detail?.omdb?.imdbRating)))],
    ['میانگین Rotten Tomatoes', fa(avg(list.map((t) => t.detail?.omdb?.rtScore)))],
    ['میانگین Metacritic', fa(avg(list.map((t) => t.detail?.omdb?.metascore)))],
    ['میانگین محبوبیت', fa(avg(list.map((t) => t.detail?.popularity)))],
    ['میانگین تعداد رأی', fa(avg(list.map((t) => t.detail?.voteCount)))],
    ['میانگین فاصله اکران تا تماشا (روز)', fa(avg(gaps))]
  ];
});
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-xl font-black text-slate-100">گزارش تماشای من</h2>
      <div class="flex gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1">
        <button v-for="p in periods" :key="p.key" type="button" class="rounded-lg px-3 py-1.5 text-xs font-bold"
          :class="period === p.key ? 'bg-amber-500 text-slate-950' : 'text-slate-400'" @click="period = p.key">
          {{ p.label }}
        </button>
      </div>
    </div>

    <div v-if="Object.keys(filters).length" class="flex flex-wrap gap-2">
      <button v-for="(value, key) in filters" :key="key" type="button"
        class="rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950" @click="toggleFilter(String(key), value)">
        {{ fa(value) }} ✕
      </button>
    </div>

    <div v-if="loading" class="h-40 animate-pulse rounded-2xl bg-slate-900/50"></div>
    <EmptyState v-else-if="failed" icon="film" title="خواندن گزارش ناموفق بود" description="دوباره تلاش کنید."
      action-text="تلاش دوباره" @action="load" />
    <EmptyState v-else-if="!titles.length" icon="film" title="چیزی برای گزارش نیست"
      description="فیلم‌های دیده‌شده را علامت بزنید یا فیلترها را تغییر دهید." />

    <template v-else>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <div v-for="[label, value] in cards" :key="label" class="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[10px] text-slate-400">{{ label }}</span>
          <span class="mt-1 block truncate text-sm font-extrabold text-amber-300" :title="value">{{ value }}</span>
        </div>
      </div>

      <MonthlyChart title="تماشا در ۱۲ ماه اخیر" :items="monthly" />

      <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <ChartCard v-for="c in charts" :key="c.key" :title="c.label" :type="c.chart" :items="c.items"
          :selected="filters[c.key]" @select="toggleFilter(c.key, $event)" />
      </div>

      <section class="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
        <button
          type="button"
          class="flex w-full items-center justify-between gap-3 p-4 text-right transition hover:bg-slate-800/40"
          :aria-expanded="showList"
          aria-controls="watched-titles-list"
          @click="showList = !showList"
        >
          <span class="flex min-w-0 items-center gap-2 text-sm font-bold text-slate-100">
            <SvgIcon name="film" size="16" class-name="text-amber-400" />
            <span class="truncate">لیست فیلم‌های دیده‌شده</span>
            <span class="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-amber-300">
              {{ fa(titles.length) }}
            </span>
          </span>
          <span class="flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-slate-400">
            {{ showList ? 'بستن' : 'نمایش' }}
            <SvgIcon name="chevron-down" size="14" :class-name="showList ? 'rotate-180 transition' : 'transition'" />
          </span>
        </button>

        <div v-if="showList" id="watched-titles-list" class="border-t border-slate-800 p-3">
          <ul class="grid gap-2 md:grid-cols-2">
            <li v-for="t in visible" :key="`${t.type}_${t.id}`" class="min-w-0 rounded-xl border border-slate-800 bg-slate-950/40 p-3 text-xs text-slate-400">
              <router-link :to="`/title/${t.type}/${t.id}/`" class="block truncate text-sm font-bold text-slate-100">
                {{ t.title || 'بدون نام' }}
              </router-link>
              <p>{{ t.detail?.genres.map((g) => g.name).join('، ') }}</p>
              <p>امتیاز من: {{ fa(t.rating) }} · IMDb: {{ fa(t.detail?.omdb?.imdbRating) }} · مدت: {{ fa(t.detail?.runtime) }}</p>
              <p v-if="t.detail?.omdb?.awards" dir="auto">{{ t.detail.omdb.awards }}</p>
              <p v-if="t.detail?.omdb?.boxOffice">فروش: {{ t.detail.omdb.boxOffice }}</p>
              <p v-if="t.comment" class="mt-1 whitespace-pre-line text-slate-300">{{ t.comment }}</p>
            </li>
          </ul>
          <p class="py-3 text-center text-[11px] text-slate-500">
            نمایش {{ fa(visible.length) }} از {{ fa(titles.length) }} فیلم
            <template v-if="visible.length < titles.length"> - برای دیدن بقیه به پایین اسکرول کنید</template>
          </p>
        </div>
      </section>
    </template>
  </div>
</template>
