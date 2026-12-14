<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { usePollStore } from '../../stores/pollStore.js';
import { PollEntry } from '../../types/index.js';
import { PersianUtils } from '../../services/PersianUtils.js';

export type ReviewTarget = Pick<PollEntry, 'type' | 'id' | 'title' | 'posterPath' | 'releaseDate'>;

const props = defineProps<{ target: ReviewTarget }>();
const store = usePollStore();
const ready = ref(false);
const saving = ref(false);
const saved = ref(false);

// Edits stay local until the user presses "ذخیره".
const watched = ref(false);
const rating = ref<number | null>(null);
const comment = ref('');

const entry = () => store.getEntry(props.target.type, props.target.id);
const hasEntry = computed(() => Boolean(entry()));

const dirty = computed(() => {
  const current = entry();
  return (
    watched.value !== Boolean(current?.watched) ||
    rating.value !== (current?.rating ?? null) ||
    comment.value.trim() !== (current?.comment ?? '').trim()
  );
});

function sync(): void {
  const current = entry();
  watched.value = Boolean(current?.watched);
  rating.value = current?.rating ?? null;
  comment.value = current?.comment ?? '';
  saved.value = false;
}

onMounted(async () => {
  await store.ensureLoaded();
  sync();
  ready.value = true;
});

watch([watched, rating, comment], () => {
  if (saved.value) saved.value = false;
});

function pickStar(star: number): void {
  rating.value = rating.value === star ? null : star;
  if (rating.value !== null) watched.value = true;
}

async function save(): Promise<void> {
  if (saving.value || !dirty.value) return;
  saving.value = true;
  try {
    await store.setWatched(props.target, watched.value);
    await store.patch(props.target, { rating: rating.value, comment: comment.value.trim() });
    saved.value = true;
  } finally {
    saving.value = false;
  }
}

async function clear(): Promise<void> {
  if (entry()) await store.setWatched(props.target, false);
  await store.remove(props.target.type, props.target.id);
  sync();
}
</script>

<template>
  <div v-if="ready" class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <button type="button" role="switch" :aria-checked="watched"
        class="rounded-xl border px-3 py-1.5 text-xs font-bold"
        :class="watched ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-slate-700 text-slate-300'"
        @click="watched = !watched">
        {{ watched ? '✓ دیدم' : 'ندیدم' }}
      </button>
      <div class="flex" dir="ltr">
        <button v-for="star in 5" :key="star" type="button" class="p-1 text-xl"
          :class="star <= (rating ?? 0) ? 'text-amber-400' : 'text-slate-600'"
          :aria-label="`${PersianUtils.toPersianDigits(star)} ستاره`" @click="pickStar(star)">★</button>
      </div>
    </div>
    <textarea v-model="comment" rows="3" maxlength="2000" placeholder="نظر شخصی شما (اختیاری)..."
      class="w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-200"></textarea>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <button type="button"
          class="rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="saving || !dirty" @click="save">
          {{ saving ? 'در حال ذخیره...' : 'ذخیره' }}
        </button>
        <span v-if="saved" class="text-[11px] font-bold text-emerald-400">✓ ذخیره شد</span>
      </div>
      <button v-if="hasEntry" type="button" class="text-[11px] font-bold text-rose-400" @click="clear">پاک کردن</button>
    </div>
  </div>
</template>
