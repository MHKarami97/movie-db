<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { AnalysisChannelFile, AnalysisIndexFile, AnalysisVideo } from '../types/index.js';
import { DataRepository } from '../services/DataRepository.js';
import { JalaliDateService } from '../services/JalaliDateService.js';
import { PersianUtils } from '../services/PersianUtils.js';
import { WorkerClient } from '../services/WorkerClient.js';
import { useAnalysisStore } from '../stores/analysisStore.js';
import { useInfiniteScroll } from '../composables/useInfiniteScroll.js';
import EmptyState from '../components/common/EmptyState.vue';
import SvgIcon from '../components/common/SvgIcon.vue';
import AnalysisControls from '../components/analysis/AnalysisControls.vue';
import AnalysisFilterDrawer from '../components/analysis/AnalysisFilterDrawer.vue';
import {
  AnalysisFilters,
  countActiveAnalysisFilters,
  createDefaultAnalysisFilters,
  matchesAnalysisFilters
} from '../components/analysis/analysisFilters.js';

type FilterTab = 'all' | 'watched' | 'unwatched' | 'rated';
type SortMode = 'newest' | 'oldest' | 'rating' | 'views' | 'likes';

interface VideoRow {
  video: AnalysisVideo;
  watched: boolean;
  rating: number | null;
}

const PAGE_SIZE = 20;
const CHANNEL_STORAGE_KEY = 'analysis_selected_channel_v1';

const dataRepo = new DataRepository();
const dateService = new JalaliDateService();
const workerClient = new WorkerClient();
const analysisStore = useAnalysisStore();

const index = ref<AnalysisIndexFile | null>(null);
const activeSlug = ref('');
const channel = ref<AnalysisChannelFile | null>(null);
const initialLoading = ref(true);
const channelLoading = ref(false);
const loadFailed = ref(false);

const searchQuery = ref('');
const activeFilter = ref<FilterTab>('all');
const sortBy = ref<SortMode>('newest');
const listTop = ref<HTMLElement | null>(null);
const filters = ref<AnalysisFilters>(createDefaultAnalysisFilters());
const showFilters = ref(false);

const activeFilterCount = computed(() => countActiveAnalysisFilters(filters.value));

const sortOptions: ReadonlyArray<{ key: SortMode; label: string }> = [
  { key: 'newest', label: 'تازه‌ترین' },
  { key: 'oldest', label: 'قدیمی‌ترین' },
  { key: 'views', label: 'بازدید' },
  { key: 'likes', label: 'لایک' },
  { key: 'rating', label: 'امتیاز من' }
];

const channelCache = new Map<string, AnalysisChannelFile>();

async function loadChannel(slug: string): Promise<void> {
  if (!slug) return;
  const cached = channelCache.get(slug);
  if (cached) {
    channel.value = cached;
    return;
  }

  channelLoading.value = true;
  try {
    const data = await dataRepo.getAnalysisChannel(slug);
    if (data) channelCache.set(slug, data);
    channel.value = data;
  } finally {
    channelLoading.value = false;
  }
}

onMounted(async () => {
  await analysisStore.ensureLoaded();
  try {
    index.value = await dataRepo.getAnalysisIndex();
  } catch {
    index.value = null;
  }

  const channels = index.value?.channels ?? [];
  if (channels.length > 0) {
    const stored = localStorage.getItem(CHANNEL_STORAGE_KEY);
    activeSlug.value = channels.some((c) => c.slug === stored) ? (stored as string) : channels[0].slug;
    await loadChannel(activeSlug.value);
  } else {
    loadFailed.value = true;
  }

  initialLoading.value = false;
});

function selectChannel(slug: string): void {
  if (slug === activeSlug.value) return;
  activeSlug.value = slug;
  localStorage.setItem(CHANNEL_STORAGE_KEY, slug);
  searchQuery.value = '';
  activeFilter.value = 'all';
  listTop.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  void loadChannel(slug);
}

const rows = computed<VideoRow[]>(() => {
  const videos = channel.value?.videos ?? [];
  return videos.map((video) => {
    const entry = analysisStore.getEntry(activeSlug.value, video.id);
    return {
      video,
      watched: Boolean(entry?.watched),
      rating: entry?.rating ?? null
    };
  });
});

const tabCounts = computed(() => {
  let watched = 0;
  let rated = 0;
  for (const row of rows.value) {
    if (row.watched) watched++;
    if (row.rating !== null) rated++;
  }
  return {
    all: rows.value.length,
    watched,
    unwatched: rows.value.length - watched,
    rated
  };
});

const tabs = computed<ReadonlyArray<{ key: FilterTab; label: string; icon: string; count: number }>>(
  () => [
    { key: 'all', label: 'همه', icon: 'play', count: tabCounts.value.all },
    { key: 'unwatched', label: 'دیده‌نشده', icon: 'eye', count: tabCounts.value.unwatched },
    { key: 'watched', label: 'دیده‌شده', icon: 'check', count: tabCounts.value.watched },
    { key: 'rated', label: 'امتیازداده', icon: 'star', count: tabCounts.value.rated }
  ]
);

const filteredRows = computed<VideoRow[]>(() => {
  const query = PersianUtils.normalizePersianText(searchQuery.value);

  const result = rows.value.filter((row) => {
    if (activeFilter.value === 'watched' && !row.watched) return false;
    if (activeFilter.value === 'unwatched' && row.watched) return false;
    if (activeFilter.value === 'rated' && row.rating === null) return false;
    if (!matchesAnalysisFilters(filters.value, row.video)) return false;

    if (query) {
      const haystack = PersianUtils.normalizePersianText(row.video.title);
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  return result.sort((a, b) => {
    if (sortBy.value === 'rating') {
      const diff = (b.rating ?? 0) - (a.rating ?? 0);
      if (diff !== 0) return diff;
    }
    if (sortBy.value === 'views') {
      const diff = (b.video.views ?? -1) - (a.video.views ?? -1);
      if (diff !== 0) return diff;
    }
    if (sortBy.value === 'likes') {
      const diff = (b.video.likes ?? -1) - (a.video.likes ?? -1);
      if (diff !== 0) return diff;
    }
    if (sortBy.value === 'oldest') {
      return a.video.publishedAt.localeCompare(b.video.publishedAt);
    }
    return b.video.publishedAt.localeCompare(a.video.publishedAt);
  });
});

const { visibleCount, reset: resetVisible } = useInfiniteScroll(
  () => filteredRows.value.length,
  PAGE_SIZE
);
const visibleRows = computed(() => filteredRows.value.slice(0, visibleCount.value));

watch([activeSlug, activeFilter, searchQuery, sortBy, filters], resetVisible, { deep: true });

const totals = computed(() => {
  const rated = rows.value.filter((row) => row.rating !== null);
  const average =
    rated.length === 0
      ? null
      : Math.round((rated.reduce((sum, row) => sum + (row.rating ?? 0), 0) / rated.length) * 10) / 10;

  return {
    videos: rows.value.length,
    watched: tabCounts.value.watched,
    rated: tabCounts.value.rated,
    average
  };
});

const activeChannelTitle = computed(
  () =>
    channel.value?.channel.title ||
    index.value?.channels.find((item) => item.slug === activeSlug.value)?.title ||
    'تحلیل‌ها'
);

function formatDate(iso: string): string {
  if (!iso) return '';
  return dateService.formatJalali(iso);
}

function formatViews(views: number | null): string {
  if (views === null || views === undefined) return '';
  return `${PersianUtils.toPersianDigits(views.toLocaleString('en-US'))} بازدید`;
}

function clearFilters(): void {
  searchQuery.value = '';
  activeFilter.value = 'all';
  filters.value = createDefaultAnalysisFilters();
}

function youtubeUrl(video: AnalysisVideo): string {
  return video.link || `https://www.youtube.com/watch?v=${video.id}`;
}

/**
 * Thumbnails are fetched through the worker so they are cached at the edge and
 * load even where `i.ytimg.com` is blocked. Falls back to the stored URL when
 * the video id is missing.
 */
function thumbnailUrl(video: AnalysisVideo): string {
  return video.id ? workerClient.getYoutubeThumbnailUrl(video.id) : video.thumbnail;
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 class="flex items-center gap-2 text-xl font-black text-slate-100">
          <SvgIcon name="analysis" size="22" class-name="text-amber-400" />
          <span>تحلیل</span>
        </h2>
        <p class="mt-1 text-xs leading-relaxed text-slate-400">
          آرشیو تحلیل‌های ویدیویی کانال‌های یوتیوب؛ ویدیوها را ببینید،
          علامت «دیده‌ام» بزنید و امتیاز خودتان را ثبت کنید.
        </p>
      </div>
    </div>

    <div v-if="initialLoading" class="space-y-4">
      <div class="h-12 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
      <div v-for="i in 5" :key="i" class="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
    </div>

    <EmptyState
      v-else-if="loadFailed || !index || index.channels.length === 0"
      icon="analysis"
      title="هنوز داده‌ای برای تحلیل همگام نشده است"
      description="این بخش از فید عمومی کانال‌های یوتیوب پر می‌شود به‌محض نوشته‌شدن فایل‌ها، کانال‌ها همین‌جا نمایش داده می‌شوند."
    />

    <template v-else>
      <!-- Channel tabs -->
      <div
        role="tablist"
        aria-label="کانال‌های تحلیل"
        class="scrollbar-hidden -mx-1 flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60 p-1.5"
      >
        <button
          v-for="item in index.channels"
          :key="item.slug"
          type="button"
          role="tab"
          :aria-selected="activeSlug === item.slug"
          class="flex min-w-max flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition"
          :class="
            activeSlug === item.slug
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
          "
          @click="selectChannel(item.slug)"
        >
          <SvgIcon name="play" size="15" />
          <span class="truncate">{{ item.title }}</span>
          <span
            class="rounded-md px-1.5 py-0.5 text-[10px] tabular-nums"
            :class="activeSlug === item.slug ? 'bg-slate-950/20 text-slate-900' : 'bg-slate-800 text-slate-300'"
          >
            {{ PersianUtils.toPersianDigits(item.videoCount) }}
          </span>
        </button>
      </div>

      <div class="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs leading-relaxed text-amber-200/90">
        «دیده‌ام» و امتیاز شما فقط روی همین دستگاه ذخیره می‌شود و به سروری ارسال نمی‌شود. برای انتقال به
        دستگاه دیگر از «تنظیمات ← داده‌ها و پشتیبان» خروجی JSON بگیرید.
      </div>

      <!-- Local stats -->
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[10px] text-slate-400">تحلیل‌ها</span>
          <span class="mt-1 block text-lg font-extrabold text-slate-200">
            {{ PersianUtils.toPersianDigits(totals.videos) }}
          </span>
        </div>
        <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[10px] text-slate-400">دیده‌ام</span>
          <span class="mt-1 block text-lg font-extrabold text-emerald-300">
            {{ PersianUtils.toPersianDigits(totals.watched) }}
          </span>
        </div>
        <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[10px] text-slate-400">امتیاز داده‌ام</span>
          <span class="mt-1 block text-lg font-extrabold text-cyan-300">
            {{ PersianUtils.toPersianDigits(totals.rated) }}
          </span>
        </div>
        <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[10px] text-slate-400">میانگین امتیاز من</span>
          <span class="mt-1 block text-lg font-extrabold text-violet-300">
            {{ totals.average === null ? '-' : PersianUtils.toPersianDigits(totals.average) }}
          </span>
        </div>
      </div>

      <!-- Search + filters -->
      <div ref="listTop" class="space-y-3">
        <div class="relative">
          <span class="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500">
            <SvgIcon name="search" size="18" />
          </span>
          <input
            v-model="searchQuery"
            type="search"
            placeholder="جستجو در عنوان تحلیل‌ها..."
            class="w-full rounded-2xl border border-slate-800 bg-slate-900 py-3 pr-11 pl-10 text-sm text-slate-100 placeholder-slate-500 shadow-lg focus:border-amber-500 focus:outline-none"
            aria-label="جستجو در تحلیل‌ها"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-slate-300"
            aria-label="پاک کردن متن جستجو"
            @click="searchQuery = ''"
          >
            <SvgIcon name="close" size="16" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="فیلتر تحلیل‌ها"
          class="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/60 p-1.5 sm:grid-cols-4"
        >
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            role="tab"
            :aria-selected="activeFilter === tab.key"
            class="flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[11px] font-bold transition sm:gap-2 sm:px-3 sm:text-xs"
            :class="
              activeFilter === tab.key
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            "
            @click="activeFilter = tab.key"
          >
            <SvgIcon :name="tab.icon" size="15" />
            <span class="truncate">{{ tab.label }}</span>
            <span
              class="rounded-md px-1.5 py-0.5 text-[10px] tabular-nums"
              :class="activeFilter === tab.key ? 'bg-slate-950/20 text-slate-900' : 'bg-slate-800 text-slate-300'"
            >
              {{ PersianUtils.toPersianDigits(tab.count) }}
            </span>
          </button>
        </div>

        <div class="space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="min-w-0 truncate text-sm font-bold text-slate-200">
              {{ activeChannelTitle }}
            </h3>
            <button
              type="button"
              class="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700"
              aria-label="فیلتر تحلیل‌ها"
              @click="showFilters = true"
            >
              <SvgIcon name="filter" size="14" class-name="shrink-0 text-amber-400" />
              <span class="whitespace-nowrap">فیلترها</span>
              <span
                v-if="activeFilterCount > 0"
                class="shrink-0 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold leading-4 text-slate-950"
              >
                {{ PersianUtils.toPersianDigits(activeFilterCount) }}
              </span>
            </button>
          </div>

          <div class="space-y-1.5">
            <span class="block text-[11px] font-bold text-slate-400">مرتب‌سازی</span>
            <div
              class="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1"
              role="tablist"
              aria-label="مرتب‌سازی تحلیل‌ها"
            >
              <button
                v-for="option in sortOptions"
                :key="option.key"
                type="button"
                role="tab"
                :aria-selected="sortBy === option.key"
                class="flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition sm:text-xs"
                :class="
                  sortBy === option.key
                    ? 'bg-amber-500 font-bold text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                "
                @click="sortBy = option.key"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="channelLoading" class="space-y-3">
        <div v-for="i in 4" :key="i" class="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
      </div>

      <EmptyState
        v-else-if="!channel"
        icon="analysis"
        title="داده این کانال موجود نیست"
        description="فایل این کانال هنوز در داده‌ها نوشته نشده است. همگام‌سازی بعدی آن را اضافه می‌کند."
      />

      <EmptyState
        v-else-if="rows.length === 0"
        icon="play"
        title="هنوز ویدیویی برای این کانال ثبت نشده است"
        description="ویدیوهای جدید کانال در همگام‌سازی بعدی (هر ۱۲ ساعت) به این فهرست اضافه می‌شوند."
      />

      <EmptyState
        v-else-if="filteredRows.length === 0"
        icon="search"
        :title="searchQuery.trim() ? 'نتیجه‌ای برای جستجو پیدا نشد' : 'در این فیلتر ویدیویی نیست'"
        :description="
          searchQuery.trim()
            ? 'عبارت دیگری را امتحان کنید یا فیلترها را پاک کنید.'
            : 'هنوز ویدیویی در این دسته ثبت نشده است.'
        "
        action-text="پاک کردن جستجو و فیلترها"
        @action="clearFilters"
      />

      <div v-else class="space-y-3">
        <article
          v-for="row in visibleRows"
          :key="row.video.id"
          class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 transition hover:border-slate-700 sm:p-3.5"
        >
          <div class="flex flex-col gap-3 sm:flex-row sm:gap-4">
            <router-link
              :to="`/analysis/${activeSlug}/${row.video.id}/`"
              class="group relative block w-full shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 sm:w-44"
              :aria-label="row.video.title"
            >
              <img
                v-if="thumbnailUrl(row.video)"
                :src="thumbnailUrl(row.video)"
                :alt="row.video.title"
                loading="lazy"
                crossorigin="anonymous"
                class="aspect-video w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div v-else class="flex aspect-video w-full items-center justify-center text-slate-600">
                <SvgIcon name="play" size="26" />
              </div>
              <span
                v-if="row.watched"
                class="absolute right-2 top-2 rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
              >
                دیده‌ام
              </span>
              <span
                v-if="row.video.duration"
                class="absolute bottom-2 left-2 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-100"
              >
                {{ PersianUtils.formatClockDuration(row.video.duration) }}
              </span>
            </router-link>

            <div class="min-w-0 flex-1 space-y-2.5">
              <router-link
                :to="`/analysis/${activeSlug}/${row.video.id}/`"
                class="line-clamp-2 block text-sm font-bold leading-6 text-slate-100 hover:text-amber-300"
              >
                {{ row.video.title }}
              </router-link>

              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <span v-if="row.video.publishedAt" class="flex items-center gap-1">
                  <SvgIcon name="calendar" size="12" />
                  {{ formatDate(row.video.publishedAt) }}
                </span>
                <span v-if="row.video.duration" class="flex items-center gap-1">
                  <SvgIcon name="clock" size="12" />
                  {{ PersianUtils.formatClockDuration(row.video.duration) }}
                </span>
                <span v-if="row.video.views != null" class="flex items-center gap-1">
                  <SvgIcon name="eye" size="12" />
                  {{ formatViews(row.video.views) }}
                </span>
                <a
                  :href="youtubeUrl(row.video)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="flex items-center gap-1 text-slate-400 hover:text-amber-300"
                >
                  <SvgIcon name="external-link" size="12" />
                  یوتیوب
                </a>
              </div>

              <AnalysisControls
                :channel-slug="activeSlug"
                :video-id="row.video.id"
                :title="row.video.title"
              />
            </div>
          </div>
        </article>

        <div class="flex flex-col items-center gap-2 py-4 text-center">
          <div
            v-if="visibleRows.length < filteredRows.length"
            class="h-6 w-6 animate-spin rounded-full border-2 border-slate-700 border-t-amber-400"
            aria-hidden="true"
          ></div>
          <span class="text-[11px] text-slate-500">
            نمایش {{ PersianUtils.toPersianDigits(visibleRows.length) }} از
            {{ PersianUtils.toPersianDigits(filteredRows.length) }} تحلیل
            <template v-if="visibleRows.length < filteredRows.length"> - برای دیدن بقیه به پایین اسکرول کنید</template>
          </span>
        </div>
      </div>
    </template>

    <AnalysisFilterDrawer
      v-model="filters"
      :open="showFilters"
      :result-count="filteredRows.length"
      @close="showFilters = false"
    />
  </div>
</template>
