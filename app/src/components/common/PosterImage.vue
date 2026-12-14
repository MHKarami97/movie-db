<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import SvgIcon from './SvgIcon.vue';

const MAX_RETRIES = 4;
const RETRY_BASE_DELAY_MS = 700;
const PREVIEW_SIZE = 'w92';
const IMAGE_SIZE_PATTERN = /\/(w45|w92|w154|w185|w300|w342|w500|w780|w1280|h632|original)\//;

const props = withDefaults(
  defineProps<{
    src: string;
    alt: string;
    placeholderIcon?: 'film' | 'user';
    iconSize?: number;
    eager?: boolean;
    imgClass?: string;
    sizes?: string;
  }>(),
  { placeholderIcon: 'film', iconSize: 32, eager: false, imgClass: '', sizes: '100vw' }
);

/**
 * A request that stalls in the network layer never fires `load` or `error`, so
 * the <img> would stay invisible forever. A watchdog recreates the element to
 * start a fresh request instead of waiting on a dead one.
 */
function timeoutFor(width: number): number {
  // The worker gives up on a slow upstream after 8 s and answers 504; the
  // watchdog must stay above that so it never cancels a request that is about
  // to get a real (non-error) answer.
  return width <= 200 ? 12_000 : 18_000;
}

const loaded = ref(false);
const failed = ref(false);
const attempt = ref(0);
const retryNonce = ref(0);
/** Set once the full-size request has failed and a smaller variant is tried. */
const usingFallback = ref(false);

const previewLoaded = ref(false);
const previewAttempt = ref(0);
const previewNonce = ref(0);

let retryTimer: ReturnType<typeof setTimeout> | undefined;
let previewRetryTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * The next smaller TMDB size of the same artwork, used when the requested one
 * cannot be delivered. On some routes a response over ~90 KB is cut off, so a
 * w500 that never arrives still becomes a usable w342/w185 instead of an empty
 * card.
 */
const fallbackSrc = computed(() => {
  const match = props.src.match(IMAGE_SIZE_PATTERN);
  if (!match) return '';

  const current = Number(match[1].replace(/\D/g, ''));
  const smaller = [92, 154, 185, 342, 500, 780, 1280].filter((width) => width < current).pop();
  return smaller ? props.src.replace(match[0], `/w${smaller}/`) : '';
});

const effectiveSrc = computed(() =>
  usingFallback.value && fallbackSrc.value ? fallbackSrc.value : props.src
);
const imgKey = computed(() => `${effectiveSrc.value}::${retryNonce.value}`);

/** Width of the size segment in the requested URL, when it has one. */
const requestedWidth = computed(() => {
  const match = effectiveSrc.value.match(IMAGE_SIZE_PATTERN);
  return match ? Number(match[1].replace(/\D/g, '')) : null;
});

/**
 * A tiny copy of the same artwork used as the first paint. Small TMDB variants
 * are a few KB, are almost always already cached at the edge/Service Worker,
 * and keep the card from staying empty while the full-size request is loading.
 */
const previewSrc = computed(() => {
  if (!props.src) return '';
  const match = props.src.match(IMAGE_SIZE_PATTERN);
  if (!match) return '';

  const width = Number(match[1].replace(/\D/g, ''));
  // Already small: a second request would only add traffic.
  if (width > 0 && width <= 185) return '';

  return props.src.replace(match[0], `/${PREVIEW_SIZE}/`);
});

const previewKey = computed(() => `${previewSrc.value}::${previewNonce.value}`);

/**
 * Build a srcset from the size already present in the Worker URL. Small
 * thumbnails can then download w92/w154 instead of the full w185/w500 image.
 */
const srcset = computed(() => {
  if (!effectiveSrc.value) return undefined;

  const match = effectiveSrc.value.match(IMAGE_SIZE_PATTERN);
  if (!match) return undefined;

  const currentWidth = Number(match[1].replace(/\D/g, ''));
  // Skip tiny intermediate sizes so a slow connection is not forced onto a
  // near-full-size download via an oversized candidate list.
  const widths = [92, 154, 185, 342, 500, 780, 1280].filter((width) => width <= currentWidth);
  if (widths.length < 2) return undefined;

  return widths
    .map((width) => `${effectiveSrc.value.replace(match[0], `/w${width}/`)} ${width}w`)
    .join(', ');
});

function clearRetryTimer(): void {
  if (retryTimer !== undefined) {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  }
}

function clearPreviewRetryTimer(): void {
  if (previewRetryTimer !== undefined) {
    clearTimeout(previewRetryTimer);
    previewRetryTimer = undefined;
  }
}

function markLoaded(): void {
  loaded.value = true;
  failed.value = false;
  clearRetryTimer();
}

function markPreviewLoaded(): void {
  previewLoaded.value = true;
  previewAttempt.value = 0;
  clearPreviewRetryTimer();
}

/** Called on every mount, i.e. also each time the element is recreated. */
function bindImg(el: unknown): void {
  if (!(el instanceof HTMLImageElement)) return;

  // Cached / Service Worker responses can decode before Vue attaches @load.
  if (el.complete && el.naturalWidth > 0) {
    markLoaded();
    return;
  }

  clearRetryTimer();
  retryTimer = setTimeout(handleError, timeoutFor(requestedWidth.value ?? 0));
}

function bindPreviewImg(el: unknown): void {
  if (!(el instanceof HTMLImageElement)) return;

  if (el.complete && el.naturalWidth > 0) {
    markPreviewLoaded();
    return;
  }

  clearPreviewRetryTimer();
  previewRetryTimer = setTimeout(handlePreviewError, timeoutFor(92));
}

function handleError(): void {
  clearRetryTimer();

  if (attempt.value >= MAX_RETRIES) {
    // The requested size never arrived. Try the next smaller variant once: a
    // truncated large body is a network limit, not a missing poster.
    if (!usingFallback.value && fallbackSrc.value) {
      usingFallback.value = true;
      attempt.value = 0;
      loaded.value = false;
      retryNonce.value += 1;
      return;
    }

    // Keep the <img> in the DOM so "Open image in new tab" still works and a
    // late network success can still paint. Only stop auto-retrying.
    failed.value = true;
    return;
  }

  // Jitter keeps a grid of failing posters from retrying in lockstep, which
  // would hit the Worker with the whole burst again at the same instant.
  const delay = RETRY_BASE_DELAY_MS * 2 ** attempt.value * (0.7 + Math.random() * 0.6);
  retryTimer = setTimeout(() => {
    attempt.value += 1;
    loaded.value = false;
    // Recreate the <img> with the same URL. No cache-busting query is added,
    // so retries still hit the Cloudflare/Workbox cache instead of TMDB.
    retryNonce.value += 1;
  }, delay);
}

function handlePreviewError(): void {
  clearPreviewRetryTimer();

  if (previewAttempt.value >= MAX_RETRIES) return;

  const delay = RETRY_BASE_DELAY_MS * 2 ** previewAttempt.value * (0.7 + Math.random() * 0.6);
  previewRetryTimer = setTimeout(() => {
    previewAttempt.value += 1;
    previewNonce.value += 1;
  }, delay);
}

function reset(): void {
  clearRetryTimer();
  clearPreviewRetryTimer();
  loaded.value = false;
  failed.value = false;
  attempt.value = 0;
  retryNonce.value = 0;
  usingFallback.value = false;
  previewLoaded.value = false;
  previewAttempt.value = 0;
  previewNonce.value = 0;
}

watch(() => props.src, reset);

onBeforeUnmount(() => {
  clearRetryTimer();
  clearPreviewRetryTimer();
});
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-slate-800">
    <div
      class="absolute inset-0 flex items-center justify-center text-slate-600"
      :class="{ 'animate-pulse': src && !loaded && !previewLoaded && !failed }"
      aria-hidden="true"
    >
      <SvgIcon :name="placeholderIcon" :size="iconSize" />
    </div>

    <img
      v-if="previewSrc"
      :key="previewKey"
      :ref="bindPreviewImg"
      :src="previewSrc"
      alt=""
      aria-hidden="true"
      :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : 'low'"
      decoding="async"
      crossorigin="anonymous"
      referrerpolicy="no-referrer"
      class="absolute inset-0 h-full w-full scale-105 object-cover blur-[2px] transition-opacity duration-300"
      :class="previewLoaded && !loaded ? 'opacity-100' : 'opacity-0'"
      @load="markPreviewLoaded"
      @error="handlePreviewError"
    />

    <img
      v-if="src"
      :key="imgKey"
      :ref="bindImg"
      :src="effectiveSrc"
      :srcset="srcset"
      :sizes="sizes"
      :alt="alt"
      :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : 'auto'"
      decoding="async"
      crossorigin="anonymous"
      referrerpolicy="no-referrer"
      class="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
      :class="[loaded ? 'opacity-100' : 'opacity-0', imgClass]"
      @load="markLoaded"
      @error="handleError"
    />
  </div>
</template>
