<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { MediaType, TitleDetail, TrailerStats, VideoItem } from '../types/index.js';
import { DataRepository } from '../services/DataRepository.js';
import { WorkerClient } from '../services/WorkerClient.js';
import { JalaliDateService } from '../services/JalaliDateService.js';
import { PersianUtils } from '../services/PersianUtils.js';
import {
  buildTrailerPlaylist,
  invidiousWatchUrl,
  trailerPagePath,
  videoTypeLabel,
  youtubeWatchUrl
} from '../services/TrailerCatalog.js';
import { YoutubeThumbQuality } from '../services/interfaces.js';
import SvgIcon from '../components/common/SvgIcon.vue';
import EmptyState from '../components/common/EmptyState.vue';
import TrailerPlayer from '../components/title/TrailerPlayer.vue';
import { truncateDescription, usePageMeta } from '../services/SeoMeta.js';

const route = useRoute();
const dataRepo = new DataRepository();
const workerClient = new WorkerClient();
const dateService = new JalaliDateService();

const title = ref<TitleDetail | null>(null);
const trailerStats = ref<TrailerStats | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const failedThumbnails = ref<Record<string, boolean>>({});

const mediaType = computed<MediaType>(() => (route.params.type === 'tv' ? 'tv' : 'movie'));
const titleId = computed(() => Number.parseInt(String(route.params.id), 10));
const videoKey = computed(() => String(route.params.key ?? '').trim());

const titleName = computed(() => title.value?.title || title.value?.originalTitle || '');

/**
 * The trailer page uses the same data path as the title page: the static data
 * branch first, then the Cloudflare Worker when the record is missing there.
 */
async function load(): Promise<void> {
  loading.value = true;
  error.value = null;
  failedThumbnails.value = {};
  try {
    let detail = await dataRepo.getTitleDetail(mediaType.value, titleId.value);
    if (!detail) {
      detail = await workerClient.getTitleDetail(mediaType.value, titleId.value);
    }
    title.value = detail;

    const statsFile = await dataRepo.getTrailerStats();
    trailerStats.value = statsFile?.entries?.[`${mediaType.value}-${titleId.value}`] ?? null;
  } catch (err) {
    title.value = null;
    trailerStats.value = null;
    error.value = 'اطلاعات این عنوان در دسترس نیست یا بارگذاری با خطا مواجه شد.';
    console.error('[TrailerDetail] Error:', err);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch([mediaType, titleId], load);

const playlist = computed<VideoItem[]>(() => {
  const videos = buildTrailerPlaylist(title.value?.videos ?? []);
  // A statistics file can point at a trailer that is not in the TMDB videos
  // list; keep it playable instead of showing "not found".
  if (videoKey.value && !videos.some((video) => video.key === videoKey.value)) {
    const fallback: VideoItem = {
      key: videoKey.value,
      name: 'تریلر',
      type: 'Trailer',
      official: true
    };
    const primary = title.value?.primaryTrailer;
    if (primary?.key === videoKey.value) {
      Object.assign(fallback, {
        name: primary.name,
        type: primary.type,
        official: primary.official,
        language: primary.language,
        publishedAt: primary.publishedAt,
        size: primary.size
      });
    } else if (trailerStats.value?.key === videoKey.value) {
      Object.assign(fallback, {
        name: trailerStats.value.name,
        language: trailerStats.value.language,
        publishedAt: trailerStats.value.publishedAt
      });
    }
    return [fallback, ...videos];
  }
  return videos;
});

const currentVideo = computed<VideoItem | null>(
  () => playlist.value.find((video) => video.key === videoKey.value) ?? null
);

usePageMeta(() => {
  const detail = title.value;
  const video = currentVideo.value;
  if (!detail || !video) return null;

  const name = detail.translations.faTitle || titleName.value;
  const label = videoTypeLabel(video.type);
  const overview = detail.translations.faOverview || detail.overview || detail.omdb?.plot || '';

  return {
    title: `${label} ${name} | تقویم سینما و سریال`,
    description: overview
      ? truncateDescription(overview)
      : `تماشای ${label} ${name} همراه با اطلاعات اکران، بازیگران و امتیازها.`,
    canonicalPath: `/trailer/${detail.type}/${detail.id}/${video.key}/`,
    robots: 'index'
  };
});

const currentIndex = computed(() =>
  playlist.value.findIndex((video) => video.key === videoKey.value)
);

const previousVideo = computed<VideoItem | null>(() =>
  currentIndex.value > 0 ? playlist.value[currentIndex.value - 1] : null
);

const nextVideo = computed<VideoItem | null>(() =>
  currentIndex.value >= 0 && currentIndex.value < playlist.value.length - 1
    ? playlist.value[currentIndex.value + 1]
    : null
);

const currentStats = computed<TrailerStats | null>(() =>
  trailerStats.value?.key === videoKey.value ? trailerStats.value : null
);

function thumbnail(key: string, quality: YoutubeThumbQuality = 'mqdefault'): string {
  return key ? workerClient.getYoutubeThumbnailUrl(key, quality) : '';
}

function formatDate(iso: string | undefined): string {
  if (!iso) return '';
  return dateService.formatJalali(iso);
}

function compactNumber(value: number): string {
  const trim = (n: number): string => n.toFixed(1).replace(/\.0$/, '');
  if (value >= 1_000_000) return `${trim(value / 1_000_000)} میلیون`;
  if (value >= 1000) return `${trim(value / 1000)} هزار`;
  return String(value);
}

function formatCompact(value: number): string {
  return PersianUtils.toPersianDigits(compactNumber(value));
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <router-link
        v-if="title"
        :to="`/title/${mediaType}/${titleId}/`"
        class="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-slate-400 transition hover:text-amber-300"
      >
        <SvgIcon name="chevron-right" size="14" />
        <span class="truncate">بازگشت به {{ titleName }}</span>
      </router-link>
      <router-link
        v-else
        to="/"
        class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 transition hover:text-amber-300"
      >
        <SvgIcon name="chevron-right" size="14" />
        <span>بازگشت به تقویم</span>
      </router-link>

      <span
        v-if="!loading && playlist.length"
        class="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1 text-[11px] font-bold text-slate-400"
      >
        {{ PersianUtils.toPersianDigits(currentIndex + 1) }} از
        {{ PersianUtils.toPersianDigits(playlist.length) }} ویدیو
      </span>
    </div>

    <div v-if="loading" class="space-y-4">
      <div class="h-20 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
      <div class="aspect-video w-full animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
      <div class="h-24 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
    </div>

    <div
      v-else-if="error || !title"
      class="space-y-4 rounded-2xl border border-rose-800/40 bg-rose-950/20 p-8 text-center text-rose-300"
    >
      <p class="text-sm">{{ error || 'عنوان یافت نشد.' }}</p>
      <router-link
        to="/"
        class="inline-block rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
      >
        بازگشت به تقویم
      </router-link>
    </div>

    <EmptyState
      v-else-if="!currentVideo"
      icon="play"
      title="این ویدیو پیدا نشد"
      description="ممکن است این تریلر از فهرست ویدیوهای عنوان حذف شده باشد. صفحه فیلم را باز کنید و تریلر دیگری را انتخاب کنید."
    />

    <template v-else>
      <!-- Video header -->
      <div class="space-y-2 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
          <router-link
            :to="`/title/${mediaType}/${titleId}/`"
            class="font-bold text-amber-300 transition hover:text-amber-200"
          >
            {{ titleName }}
          </router-link>
          <span class="text-slate-600">/</span>
          <span>{{ videoTypeLabel(currentVideo.type) }}</span>
          <span
            v-if="currentVideo.official"
            class="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
          >
            رسمی
          </span>
          <span v-if="currentVideo.publishedAt" class="flex items-center gap-1">
            <SvgIcon name="calendar" size="12" />
            {{ formatDate(currentVideo.publishedAt) }}
          </span>
          <span v-if="currentVideo.language" class="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300" dir="ltr">
            {{ currentVideo.language.toUpperCase() }}
          </span>
        </div>
        <h1 class="text-lg font-black leading-8 text-slate-100 sm:text-xl" dir="auto">
          {{ currentVideo.name }}
        </h1>
      </div>

      <!-- In-app YouTube player (Invidious is only an external link below) -->
      <TrailerPlayer
        :key="currentVideo.key"
        :video-key="currentVideo.key"
        :title="currentVideo.name"
        :thumbnail-url="thumbnail(currentVideo.key, 'hqdefault')"
      />

      <!-- Direct watch actions -->
      <div class="space-y-2">
        <div class="grid gap-2 sm:grid-cols-2">
          <a
            :href="youtubeWatchUrl(currentVideo.key)"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3.5 text-sm font-black text-white transition hover:bg-rose-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400"
          >
            <SvgIcon name="play" size="17" />
            <span>تماشا در یوتیوب</span>
            <SvgIcon name="external-link" size="14" />
          </a>
          <a
            :href="invidiousWatchUrl(currentVideo.key)"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center justify-center gap-2 rounded-2xl border border-violet-500/40 bg-violet-500/15 px-4 py-3.5 text-sm font-black text-violet-200 transition hover:bg-violet-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            <SvgIcon name="play" size="17" />
            <span>تماشا در اینویدیوس</span>
            <SvgIcon name="external-link" size="14" />
          </a>
        </div>
        <p class="px-1 text-[11px] leading-6 text-slate-500">
          اینویدیوس جایگزین یوتیوب است. اگر پخش‌کننده داخلی باز نشد، از همین دکمه‌ها استفاده کنید.
        </p>
      </div>

      <!-- Trailer statistics for the current video, when available -->
      <div
        v-if="currentStats"
        class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 text-xs sm:p-5"
      >
        <div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h2 class="flex items-center gap-2 text-sm font-bold text-slate-100">
            <SvgIcon name="play" size="14" class-name="text-red-500" />
            <span>آمار این تریلر در یوتیوب</span>
          </h2>
          <span v-if="currentStats.publishedAt" class="text-[10px] text-slate-500">
            {{ formatDate(currentStats.publishedAt) }}
          </span>
        </div>

        <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
            <span class="block text-[10px] text-slate-400">بازدید</span>
            <span class="mt-0.5 block text-sm font-extrabold text-slate-100">{{ formatCompact(currentStats.views) }}</span>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
            <span class="block text-[10px] text-slate-400">لایک</span>
            <span class="mt-0.5 block text-sm font-extrabold text-slate-100">{{ formatCompact(currentStats.likes) }}</span>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
            <span class="block text-[10px] text-slate-400">دیسلایک</span>
            <span class="mt-0.5 block text-sm font-extrabold text-slate-100">{{ formatCompact(currentStats.dislikes) }}</span>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
            <span class="block text-[10px] text-slate-400">امتیاز تریلر</span>
            <span class="mt-0.5 block text-sm font-extrabold text-slate-100">
              {{ PersianUtils.toPersianDigits(currentStats.rating) }}
              <span class="text-[10px] font-normal text-slate-500">از ۵</span>
            </span>
          </div>
        </div>
      </div>

      <!-- Previous / next across every video of the title -->
      <section class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-bold text-slate-100">تریلرها و ویدیوهای این عنوان</h2>
          <span class="text-[11px] text-slate-500">
            {{ PersianUtils.toPersianDigits(playlist.length) }} ویدیو
          </span>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <router-link
            v-if="previousVideo"
            :to="trailerPagePath(mediaType, titleId, previousVideo.key)"
            class="flex min-w-0 items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/40 p-3 transition hover:border-amber-500/40 hover:bg-slate-900"
          >
            <SvgIcon name="chevron-right" size="16" class-name="shrink-0 text-amber-400" />
            <span class="min-w-0 text-right">
              <span class="block text-[10px] text-slate-500">تریلر قبلی</span>
              <span class="block truncate text-[11px] font-bold text-slate-200">{{ previousVideo.name }}</span>
            </span>
          </router-link>
          <span
            v-else
            class="flex items-center gap-2 rounded-2xl border border-dashed border-slate-800/70 p-3 text-[11px] text-slate-600"
          >
            <SvgIcon name="chevron-right" size="16" class-name="shrink-0" />
            <span>تریلر قبلی وجود ندارد</span>
          </span>

          <router-link
            v-if="nextVideo"
            :to="trailerPagePath(mediaType, titleId, nextVideo.key)"
            class="flex min-w-0 items-center justify-end gap-2 rounded-2xl border border-slate-800 bg-slate-900/40 p-3 transition hover:border-amber-500/40 hover:bg-slate-900"
          >
            <span class="min-w-0 text-left">
              <span class="block text-[10px] text-slate-500">تریلر بعدی</span>
              <span class="block truncate text-[11px] font-bold text-slate-200">{{ nextVideo.name }}</span>
            </span>
            <SvgIcon name="chevron-left" size="16" class-name="shrink-0 text-amber-400" />
          </router-link>
          <span
            v-else
            class="flex items-center justify-end gap-2 rounded-2xl border border-dashed border-slate-800/70 p-3 text-[11px] text-slate-600"
          >
            <span>تریلر بعدی وجود ندارد</span>
            <SvgIcon name="chevron-left" size="16" class-name="shrink-0" />
          </span>
        </div>

        <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <article
            v-for="video in playlist"
            :key="video.key"
            class="min-w-0 overflow-hidden rounded-2xl border transition"
            :class="
              video.key === currentVideo.key
                ? 'border-amber-500/60 bg-amber-500/10'
                : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
            "
          >
            <router-link
              :to="trailerPagePath(mediaType, titleId, video.key)"
              class="group relative block overflow-hidden bg-slate-950"
              :aria-label="video.name"
            >
              <img
                v-if="thumbnail(video.key) && !failedThumbnails[video.key]"
                :src="thumbnail(video.key)"
                :alt="video.name"
                loading="lazy"
                crossorigin="anonymous"
                class="aspect-video w-full object-cover transition duration-300 group-hover:scale-105"
                @error="failedThumbnails[video.key] = true"
              />
              <div v-else class="flex aspect-video w-full items-center justify-center text-slate-600">
                <SvgIcon name="play" size="26" />
              </div>

              <span
                v-if="video.key === currentVideo.key"
                class="absolute right-2 top-2 rounded-md bg-amber-500/95 px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
              >
                در حال پخش
              </span>
              <span
                class="absolute bottom-2 left-2 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-100"
              >
                {{ videoTypeLabel(video.type) }}
              </span>
            </router-link>

            <div class="flex items-start justify-between gap-2 p-2.5">
              <router-link
                :to="trailerPagePath(mediaType, titleId, video.key)"
                class="line-clamp-2 min-w-0 text-[11px] font-bold leading-5 text-slate-200 transition hover:text-amber-300"
                dir="auto"
              >
                {{ video.name }}
              </router-link>
              <a
                :href="invidiousWatchUrl(video.key)"
                target="_blank"
                rel="noopener noreferrer"
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-500/30 bg-violet-500/10 text-violet-300 transition hover:bg-violet-500/20"
                :aria-label="`تماشای ${video.name} در اینویدیوس`"
                title="تماشا در اینویدیوس"
              >
                <SvgIcon name="external-link" size="13" />
              </a>
            </div>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>
