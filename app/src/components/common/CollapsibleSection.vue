<script setup lang="ts">
import { ref } from 'vue';
import SvgIcon from './SvgIcon.vue';
import { PersianUtils } from '../../services/PersianUtils.js';
import { JsonLocalStorage } from '../../services/JsonLocalStorage.js';

const props = withDefaults(
  defineProps<{
    title: string;
    count?: number;
    open?: boolean;
    /** When set, the open/closed state survives reloads (stored on the user's device). */
    persistKey?: string;
    /** Tailwind background class for the small accent dot next to the title. */
    accent?: string;
  }>(),
  { open: false, accent: '' }
);

const storage = new JsonLocalStorage();
const storageKey = props.persistKey ? `section_open:${props.persistKey}` : '';
const expanded = ref(storageKey ? storage.read<boolean>(storageKey, props.open) : props.open);
const fa = (v: number) => PersianUtils.toPersianDigits(v);

function toggle() {
  expanded.value = !expanded.value;
  if (storageKey) storage.write(storageKey, expanded.value);
}
</script>

<template>
  <section class="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
    <div class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center justify-between gap-3 text-right transition hover:text-amber-300"
        :aria-expanded="expanded"
        @click="toggle"
      >
        <span class="flex min-w-0 items-center gap-2 text-sm font-bold text-slate-100">
          <span v-if="accent" class="h-2 w-2 shrink-0 rounded-full" :class="accent"></span>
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

      <slot v-if="expanded" name="actions" />
    </div>

    <div v-if="expanded" class="border-t border-slate-800 p-4">
      <slot />
    </div>
  </section>
</template>
