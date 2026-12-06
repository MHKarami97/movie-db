<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import SvgIcon from './SvgIcon.vue';

const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 600;
const IMAGE_SIZE_PATTERN = /\/(w45|w92|w154|w185|w300|w342|w500|w780|w1280)\//;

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

const loaded = ref(false);
const failed = ref(false);
const attempt = ref(0);
const retryNonce = ref(0);
let retryTimer: ReturnType<typeof setTimeout> | undefined;

const effectiveSrc = computed(() => props.src);
const imgKey = computed(() => `${effectiveSrc.value}::${retryNonce.value}`);

/**
 * Build a srcset from the size already present in the Worker URL. Small
 * thumbnails can then download w92/w154 instead of the full w185/w500 image.
 */
const srcset = computed(() => {
  if (!props.src) return undefined;

  const match = props.src.match(IMAGE_SIZE_PATTERN);
  if (!match) return undefined;

  const currentWidth = Number(match[1].slice(1));
  const widths = [92, 154, 185, 300, 342, 500, 780, 1280].filter((width) => width <= currentWidth);
  if (widths.length < 2) return undefined;

  return widths
    .map((width) => `${props.src.replace(match[0], `/w${width}/`)} ${width}w`)
    .join(', ');
});

function clearRetryTimer(): void {
  if (retryTimer !== undefined) {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  }
}

function handleError(): void {
  if (attempt.value >= MAX_RETRIES) {
    failed.value = true;
    return;
  }

  const delay = RETRY_BASE_DELAY_MS * 2 ** attempt.value;
  clearRetryTimer();
  retryTimer = setTimeout(() => {
    attempt.value += 1;
    // Recreate the <img> with the same URL. No cache-busting query is added,
    // so retries still hit the Cloudflare/Workbox cache instead of TMDB.
    retryNonce.value += 1;
  }, delay);
}

watch(
  () => props.src,
  () => {
    clearRetryTimer();
    loaded.value = false;
    failed.value = false;
    attempt.value = 0;
    retryNonce.value = 0;
  }
);

onBeforeUnmount(clearRetryTimer);
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-slate-800">
    <div
      class="absolute inset-0 flex items-center justify-center text-slate-600"
      :class="{ 'animate-pulse': src && !loaded && !failed }"
      aria-hidden="true"
    >
      <SvgIcon :name="placeholderIcon" :size="iconSize" />
    </div>

    <img
      v-if="src && !failed"
      :key="imgKey"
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
      @load="loaded = true"
      @error="handleError"
    />
  </div>
</template>
