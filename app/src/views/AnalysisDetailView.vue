<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { AnalysisChannelFile, AnalysisVideo } from '../types/index.js';
import { DataRepository } from '../services/DataRepository.js';
import { JalaliDateService } from '../services/JalaliDateService.js';
import { PersianUtils } from '../services/PersianUtils.js';
import { WorkerClient } from '../services/WorkerClient.js';
import EmptyState from '../components/common/EmptyState.vue';
import SvgIcon from '../components/common/SvgIcon.vue';
import AnalysisControls from '../components/analysis/AnalysisControls.vue';
import { truncateDescription, usePageMeta } from '../services/SeoMeta.js';

const route = useRoute();
const dataRepo = new DataRepository();
const dateService = new JalaliDateService();
const workerClient = new WorkerClient();

const channelFile = ref<AnalysisChannelFile | null>(null);
const loading = ref(true);
// The player is open by default; YouTube is filtered in Iran, so the embed is
// only rendered after a reachability probe, and degrades to a poster otherwise.
const embedOpen = ref(true);
type EmbedStatus = 'probe' | 'loading' | 'loaded' | 'failed';
const embedStatus = ref<EmbedStatus>('probe');
const coverFailed = ref(false);
let embedTimer: ReturnType<typeof setTimeout> | null = null;
let embedProbeToken = 0;
const EMBED_PROBE_TIMEOUT_MS = 5000;
const EMBED_LOAD_TIMEOUT_MS = 8000;

const slug = computed(() => String(route.params.slug || ''));
const videoId = computed(() => String(route.params.videoId || ''));

const video = computed<AnalysisVideo | null>(
  () => channelFile.value?.videos.find((item) => item.id === videoId.value) ?? null
);

usePageMeta(() => {
  const item = video.value;
  if (!item) return null;

  const videoTitle = item.title || 'تحلیل ویدیویی';
  return {
    title: `${videoTitle} | تحلیل ویدیویی`,
    description: item.description
      ? truncateDescription(item.description)
      : `تحلیل ویدیویی «${videoTitle}» همراه با خلاصه و لینک تماشای ویدیو.`,
    canonicalPath: `/analysis/${slug.value}/${item.id}/`,
    robots: 'index'
  };
});

const youtubeUrl = computed(() =>
  video.value ? video.value.link || `https://www.youtube.com/watch?v=${video.value.id}` : ''
);

const embedUrl = computed(() =>
  video.value ? `https://www.youtube.com/embed/${encodeURIComponent(video.value.id)}?rel=0` : ''
);

/** Thumbnails go through the worker, because `i.ytimg.com` is blocked locally. */
const thumbnailUrl = computed(() =>
  video.value ? workerClient.getYoutubeThumbnailUrl(video.value.id, 'hqdefault') : ''
);

async function load(): Promise<void> {
  loading.value = true;
  coverFailed.value = false;
  try {
    channelFile.value = slug.value ? await dataRepo.getAnalysisChannel(slug.value) : null;
  } finally {
    loading.value = false;
    startEmbedWatch();
  }
}

/**
 * The embed is open by default, but YouTube is unreachable without a VPN and
 * the iframe would show the browser's "refused to connect" page. A `no-cors`
 * request (opaque response, no CORS needed) tells us whether the host answers
 * at all: it rejects on a refused/blocked connection. Only when it succeeds do
 * we render the iframe; otherwise the poster stays in its place.
 */
async function probeEmbedReachable(): Promise<boolean> {
  if (!embedUrl.value) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EMBED_PROBE_TIMEOUT_MS);
  try {
    await fetch(embedUrl.value, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function clearEmbedTimer(): void {
  if (embedTimer !== null) {
    clearTimeout(embedTimer);
    embedTimer = null;
  }
}

function startEmbedWatch(): void {
  clearEmbedTimer();
  const token = ++embedProbeToken;
  embedStatus.value = 'probe';
  if (!embedOpen.value) return;

  void probeEmbedReachable().then((reachable) => {
    // A newer video/open/retry superseded this probe.
    if (token !== embedProbeToken || !embedOpen.value) return;
    if (!reachable) {
      embedStatus.value = 'failed';
      return;
    }
    embedStatus.value = 'loading';
    embedTimer = setTimeout(() => {
      embedTimer = null;
      if (embedStatus.value === 'loading') embedStatus.value = 'failed';
    }, EMBED_LOAD_TIMEOUT_MS);
  });
}

function onEmbedLoad(): void {
  clearEmbedTimer();
  embedStatus.value = 'loaded';
}

function retryEmbed(): void {
  startEmbedWatch();
}

onMounted(load);
watch([slug, videoId], load);
watch(embedOpen, startEmbedWatch);
onUnmounted(() => {
  embedProbeToken++;
  clearEmbedTimer();
});

function formatDate(iso: string): string {
  if (!iso) return '';
  return dateService.formatJalali(iso);
}

function formatViews(views: number | null): string {
  if (views === null || views === undefined) return '';
  return `${PersianUtils.toPersianDigits(views.toLocaleString('en-US'))} بازدید`;
}

function formatCount(value: number | null): string {
  if (value === null || value === undefined) return '';
  return PersianUtils.toPersianDigits(value.toLocaleString('en-US'));
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-5">
    <router-link
      to="/analysis/"
      class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 transition hover:text-amber-300"
    >
      <SvgIcon name="chevron-right" size="14" />
      <span>بازگشت به تحلیل‌ها</span>
    </router-link>

    <div v-if="loading" class="space-y-4">
      <div class="aspect-video w-full animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
      <div class="h-8 w-2/3 animate-pulse rounded-lg bg-slate-900"></div>
      <div class="h-24 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
    </div>

    <EmptyState
      v-else-if="!video"
      icon="play"
      title="این تحلیل پیدا نشد"
      description="ممکن است فایل کانال یا این ویدیو هنوز همگام نشده باشد. فهرست تحلیل‌ها را بررسی کنید."
    />

    <template v-else>
      <!-- Cover: the thumbnail is the first thing on the page. -->
      <div class="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
        <img
          v-if="thumbnailUrl && !coverFailed"
          :src="thumbnailUrl"
          :alt="video.title"
          crossorigin="anonymous"
          class="aspect-video w-full object-cover"
          @error="coverFailed = true"
        />
        <div v-else class="flex aspect-video w-full items-center justify-center bg-slate-900">
          <SvgIcon name="play" size="40" class-name="text-slate-700" />
        </div>
      </div>

      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
          <router-link to="/analysis/" class="font-bold text-amber-300 hover:text-amber-200">
            {{ channelFile?.channel.title }}
          </router-link>
          <span v-if="video.publishedAt" class="flex items-center gap-1">
            <SvgIcon name="calendar" size="12" />
            {{ formatDate(video.publishedAt) }}
          </span>
          <span v-if="video.duration" class="flex items-center gap-1">
            <SvgIcon name="clock" size="12" />
            {{ PersianUtils.formatClockDuration(video.duration) }}
          </span>
          <span v-if="video.views != null" class="flex items-center gap-1">
            <SvgIcon name="eye" size="12" />
            {{ formatViews(video.views) }}
          </span>
          <span v-if="video.likes != null" class="flex items-center gap-1">
            <SvgIcon name="star" size="12" />
            {{ formatCount(video.likes) }} لایک
          </span>
          <span v-if="video.dislikes != null" class="flex items-center gap-1">
            <SvgIcon name="close" size="12" />
            {{ formatCount(video.dislikes) }} دیسلایک
          </span>
        </div>
        <h1 class="text-lg font-black leading-8 text-slate-100 sm:text-xl" dir="auto">{{ video.title }}</h1>
      </div>

      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
        <AnalysisControls
          :channel-slug="slug"
          :video-id="video.id"
          :title="video.title"
          size="md"
        />
      </div>

      <!-- In-site playback: explicit opt-in, because YouTube is filtered locally. -->
      <section class="overflow-hidden rounded-2xl border border-amber-500/30 bg-amber-500/5">
        <div class="space-y-2 p-4">
          <h2 class="flex items-center gap-2 text-sm font-bold text-amber-200">
            <SvgIcon name="info" size="16" />
            <span>نمایش داخلی ویدیو</span>
          </h2>
          <p class="text-xs leading-6 text-amber-200/90">
            پخش ویدیو در داخل سایت از سرورهای یوتیوب انجام می‌شود و ممکن است بدون VPN در دسترس نباشد.
            اگر ویدیو در این بخش باز نشد، از دکمه «تماشا در یوتیوب» در پایین همین صفحه استفاده کنید.
          </p>
        </div>

        <div class="border-t border-amber-500/20 p-4">
          <button
            type="button"
            class="flex w-full items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-slate-950/40 px-3 py-2.5 text-xs font-bold text-amber-200 transition hover:border-amber-500/60"
            :aria-expanded="embedOpen"
            @click="embedOpen = !embedOpen"
          >
            <span>{{ embedOpen ? 'بستن پخش‌کننده' : 'نمایش ویدیو در همین صفحه' }}</span>
            <SvgIcon name="chevron-down" size="14" :class-name="embedOpen ? 'rotate-180 transition' : 'transition'" />
          </button>

          <div v-if="embedOpen" class="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-black">
            <div class="relative aspect-video w-full">
              <iframe
                v-if="embedStatus === 'loading' || embedStatus === 'loaded'"
                :src="embedUrl"
                :title="video.title"
                class="h-full w-full"
                referrerpolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowfullscreen
                @load="onEmbedLoad"
              ></iframe>

              <!-- Fallback poster when YouTube cannot be reached (e.g. no VPN). -->
              <div v-else-if="embedStatus === 'failed'" class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 px-4 text-center">
                <img
                  v-if="thumbnailUrl && !coverFailed"
                  :src="thumbnailUrl"
                  :alt="video.title"
                  crossorigin="anonymous"
                  class="absolute inset-0 h-full w-full object-cover opacity-40"
                  @error="coverFailed = true"
                />
                <div class="relative z-10 flex flex-col items-center gap-2">
                  <SvgIcon name="play" size="34" class-name="text-slate-500" />
                  <p class="text-xs font-bold text-slate-300">پخش‌کننده در دسترس نیست</p>
                  <p class="max-w-xs text-[11px] leading-5 text-slate-400">
                    برای پخش داخلی به VPN نیاز است. می‌توانید دوباره تلاش کنید یا ویدیو را در یوتیوب ببینید.
                  </p>
                  <button
                    type="button"
                    class="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-200 transition hover:bg-slate-700"
                    @click="retryEmbed"
                  >
                    تلاش دوباره
                  </button>
                </div>
              </div>

              <div
                v-if="embedStatus === 'probe' || embedStatus === 'loading'"
                class="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/70"
              >
                <div class="h-6 w-6 animate-spin rounded-full border-2 border-slate-700 border-t-amber-400" aria-hidden="true"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Primary action, full width at the end of the page. -->
      <a
        :href="youtubeUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-4 text-sm font-black text-white transition hover:bg-rose-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400"
      >
        <SvgIcon name="play" size="18" />
        <span>تماشا در یوتیوب</span>
        <SvgIcon name="external-link" size="16" />
      </a>
    </template>
  </div>
</template>
