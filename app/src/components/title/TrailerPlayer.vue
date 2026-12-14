<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { invidiousEmbedUrl, youtubeEmbedUrl } from '../../services/TrailerCatalog.js';
import SvgIcon from '../common/SvgIcon.vue';

type PlayerSource = 'youtube' | 'invidious';
type EmbedStatus = 'probe' | 'loading' | 'loaded' | 'failed';

const props = defineProps<{
  videoKey: string;
  title: string;
  thumbnailUrl: string;
}>();

// YouTube is the default, but it is filtered in Iran. When the probe fails the
// player falls back to the Invidious mirror automatically.
const source = ref<PlayerSource>('youtube');
const open = ref(true);
const status = ref<EmbedStatus>('probe');
const thumbnailFailed = ref(false);
let loadTimer: ReturnType<typeof setTimeout> | null = null;
let probeToken = 0;
const EMBED_PROBE_TIMEOUT_MS = 5000;
const EMBED_LOAD_TIMEOUT_MS = 8000;

const sources: ReadonlyArray<{ key: PlayerSource; label: string }> = [
  { key: 'youtube', label: 'یوتیوب' },
  { key: 'invidious', label: 'اینویدیوس' }
];

const embedUrl = computed(() =>
  source.value === 'youtube' ? youtubeEmbedUrl(props.videoKey) : invidiousEmbedUrl(props.videoKey)
);

async function probeReachable(url: string): Promise<boolean> {
  if (!url) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EMBED_PROBE_TIMEOUT_MS);
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function clearLoadTimer(): void {
  if (loadTimer !== null) {
    clearTimeout(loadTimer);
    loadTimer = null;
  }
}

async function start(): Promise<void> {
  clearLoadTimer();
  const token = ++probeToken;
  status.value = 'probe';
  if (!open.value || !props.videoKey) return;

  const probeSource = source.value;
  const reachable = await probeReachable(embedUrl.value);
  if (token !== probeToken || !open.value || probeSource !== source.value) return;

  if (!reachable) {
    if (probeSource === 'youtube') {
      source.value = 'invidious';
      return;
    }
    status.value = 'failed';
    return;
  }

  status.value = 'loading';
  loadTimer = setTimeout(() => {
    loadTimer = null;
    if (status.value === 'loading') status.value = 'failed';
  }, EMBED_LOAD_TIMEOUT_MS);
}

function onEmbedLoad(): void {
  clearLoadTimer();
  status.value = 'loaded';
}

function retry(): void {
  void start();
}

watch([() => props.videoKey, source, open], () => void start(), { immediate: true });
onUnmounted(() => {
  probeToken++;
  clearLoadTimer();
});
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-3">
      <div
        class="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1"
        role="group"
        aria-label="منبع پخش ویدیو"
      >
        <button
          v-for="item in sources"
          :key="item.key"
          type="button"
          class="rounded-lg px-3 py-1.5 text-[11px] font-bold transition"
          :class="
            source === item.key
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          "
          :aria-pressed="source === item.key"
          @click="source = item.key"
        >
          {{ item.label }}
        </button>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5 text-[11px] font-bold text-slate-300 transition hover:border-slate-700 hover:text-slate-100"
        :aria-expanded="open"
        @click="open = !open"
      >
        <span>{{ open ? 'بستن پخش‌کننده' : 'نمایش پخش‌کننده' }}</span>
        <SvgIcon name="chevron-down" size="13" :class-name="open ? 'rotate-180 transition' : 'transition'" />
      </button>
    </div>

    <div v-if="open" class="bg-black">
      <div class="relative aspect-video w-full">
        <iframe
          v-if="status === 'loading' || status === 'loaded'"
          :src="embedUrl"
          :title="title"
          class="h-full w-full"
          referrerpolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen
          @load="onEmbedLoad"
        ></iframe>

        <div
          v-else-if="status === 'failed'"
          class="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-hidden bg-slate-950 px-4 text-center"
        >
          <img
            v-if="thumbnailUrl && !thumbnailFailed"
            :src="thumbnailUrl"
            :alt="title"
            crossorigin="anonymous"
            class="absolute inset-0 h-full w-full object-cover opacity-30"
            @error="thumbnailFailed = true"
          />
          <div class="relative z-10 flex flex-col items-center gap-2">
            <SvgIcon name="play" size="34" class-name="text-slate-500" />
            <p class="text-xs font-bold text-slate-200">پخش‌کننده در دسترس نیست</p>
            <p class="max-w-xs text-[11px] leading-5 text-slate-400">
              هر دو منبع یوتیوب و اینویدیوس پاسخ ندادند. اگر VPN روشن است دوباره تلاش کنید یا از دکمه‌های
              پایین صفحه برای تماشای مستقیم استفاده کنید.
            </p>
            <button
              type="button"
              class="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-200 transition hover:bg-slate-700"
              @click="retry"
            >
              تلاش دوباره
            </button>
          </div>
        </div>

        <div
          v-if="status === 'probe' || status === 'loading'"
          class="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/70"
        >
          <div class="h-6 w-6 animate-spin rounded-full border-2 border-slate-700 border-t-amber-400" aria-hidden="true"></div>
          <span class="sr-only">در حال آماده‌سازی پخش‌کننده</span>
        </div>
      </div>
    </div>
  </section>
</template>
