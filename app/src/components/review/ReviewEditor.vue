<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { usePollStore } from '../../stores/pollStore.js';
import { PollEntry } from '../../types/index.js';
import { PersianUtils } from '../../services/PersianUtils.js';

export type ReviewTarget = Pick<PollEntry, 'type' | 'id' | 'title' | 'posterPath' | 'releaseDate'>;

const props = defineProps<{ target: ReviewTarget }>();
const store = usePollStore();
const comment = ref('');
const ready = ref(false);
const entry = () => store.getEntry(props.target.type, props.target.id);

onMounted(async () => {
  await store.ensureLoaded();
  comment.value = entry()?.comment ?? '';
  ready.value = true;
});

async function rate(star: number): Promise<void> {
  const rating = entry()?.rating === star ? null : star;
  if (rating !== null) await store.setWatched(props.target, true);
  await store.patch(props.target, { rating });
}

async function clear(): Promise<void> {
  await store.setWatched(props.target, false);
  await store.remove(props.target.type, props.target.id);
  comment.value = '';
}
</script>

<template>
  <div v-if="ready" class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <button type="button" role="switch" :aria-checked="Boolean(entry()?.watched)"
        class="rounded-xl border px-3 py-1.5 text-xs font-bold"
        :class="entry()?.watched ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-slate-700 text-slate-300'"
        @click="store.setWatched(target, !entry()?.watched)">
        {{ entry()?.watched ? '✓ دیدم' : 'ندیدم' }}
      </button>
      <div class="flex" dir="ltr">
        <button v-for="star in 5" :key="star" type="button" class="p-1 text-xl"
          :class="star <= (entry()?.rating ?? 0) ? 'text-amber-400' : 'text-slate-600'"
          :aria-label="`${PersianUtils.toPersianDigits(star)} ستاره`" @click="rate(star)">★</button>
      </div>
    </div>
    <textarea v-model="comment" rows="3" maxlength="2000" placeholder="نظر شخصی شما (اختیاری)..."
      class="w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-200"
      @change="store.patch(target, { comment })"></textarea>
    <button v-if="entry()" type="button" class="text-[11px] font-bold text-rose-400" @click="clear">پاک کردن</button>
  </div>
</template>
