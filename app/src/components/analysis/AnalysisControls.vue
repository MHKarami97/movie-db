<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useAnalysisStore } from '../../stores/analysisStore.js';
import { PersianUtils } from '../../services/PersianUtils.js';
import SvgIcon from '../common/SvgIcon.vue';

const props = defineProps<{
  channelSlug: string;
  videoId: string;
  title: string;
  size?: 'sm' | 'md';
}>();

const store = useAnalysisStore();
const ready = ref(false);
const pending = ref(false);

const entry = computed(() => store.getEntry(props.channelSlug, props.videoId));
const watched = computed(() => Boolean(entry.value?.watched));
const rating = computed(() => entry.value?.rating ?? null);
const starSize = computed(() => (props.size === 'md' ? 'text-2xl' : 'text-xl'));

onMounted(async () => {
  await store.ensureLoaded();
  ready.value = true;
});

async function toggleWatched(): Promise<void> {
  if (pending.value) return;
  pending.value = true;
  try {
    await store.patch(
      { channelSlug: props.channelSlug, videoId: props.videoId, title: props.title },
      { watched: !watched.value }
    );
  } finally {
    pending.value = false;
  }
}

async function pickStar(star: number): Promise<void> {
  const next = rating.value === star ? null : star;
  await store.patch(
    { channelSlug: props.channelSlug, videoId: props.videoId, title: props.title },
    { rating: next }
  );
}
</script>

<template>
  <div v-if="ready" class="flex flex-wrap items-center justify-between gap-2">
    <button
      type="button"
      role="switch"
      :aria-checked="watched"
      :aria-label="watched ? `برداشتن علامت دیده‌شدن ${title}` : `علامت‌زدن ${title} به‌عنوان دیده‌شده`"
      :disabled="pending"
      class="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition disabled:opacity-60"
      :class="
        watched
          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
      "
      @click="toggleWatched"
    >
      <SvgIcon v-if="watched" name="check" size="14" />
      <span>{{ watched ? 'دیده‌ام' : 'دیده‌نشده' }}</span>
    </button>

    <div class="flex items-center" dir="ltr">
      <button
        v-for="star in 5"
        :key="star"
        type="button"
        class="p-0.5 leading-none transition hover:scale-110"
        :class="[starSize, star <= (rating ?? 0) ? 'text-amber-400' : 'text-slate-600']"
        :aria-label="`${PersianUtils.toPersianDigits(star)} ستاره برای ${title}`"
        :aria-pressed="star <= (rating ?? 0)"
        @click="pickStar(star)"
      >
        ★
      </button>
    </div>
  </div>
</template>
