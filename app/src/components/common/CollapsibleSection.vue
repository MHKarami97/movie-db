<script setup lang="ts">
import { ref } from 'vue';
import SvgIcon from './SvgIcon.vue';
import { PersianUtils } from '../../services/PersianUtils.js';

const props = withDefaults(defineProps<{ title: string; count?: number; open?: boolean }>(), { open: false });

// Content is rendered only after the user opens the section, so heavy media
// inside (gallery images, posters) is not requested beforehand.
const expanded = ref(props.open);
const fa = (v: number) => PersianUtils.toPersianDigits(v);
</script>

<template>
  <section class="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
    <button
      type="button"
      class="flex w-full items-center justify-between gap-3 p-4 text-right transition hover:bg-slate-800/40"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="flex min-w-0 items-center gap-2 text-sm font-bold text-slate-100">
        <span class="truncate">{{ title }}</span>
        <span v-if="count" class="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-amber-300">
          {{ fa(count) }}
        </span>
      </span>
      <span class="flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-slate-400">
        {{ expanded ? 'بستن' : 'نمایش' }}
        <SvgIcon name="chevron-down" size="14" :class-name="expanded ? 'rotate-180 transition' : 'transition'" />
      </span>
    </button>

    <div v-if="expanded" class="border-t border-slate-800 p-4">
      <slot />
    </div>
  </section>
</template>
