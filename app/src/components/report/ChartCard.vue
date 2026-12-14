<script setup lang="ts">
import { computed } from 'vue';
import { PersianUtils } from '../../services/PersianUtils.js';
import { Bucket } from '../../services/report/types.js';

const props = defineProps<{ title: string; items: Bucket[]; type: 'bar' | 'donut'; selected?: string }>();
defineEmits<{ (e: 'select', label: string): void }>();

const colors = ['#f59e0b', '#10b981', '#06b6d4', '#8b5cf6', '#f43f5e', '#84cc16', '#3b82f6', '#ec4899', '#14b8a6', '#94a3b8'];
const max = computed(() => Math.max(1, ...props.items.map((i) => i.count)));
const total = computed(() => props.items.reduce((sum, i) => sum + i.count, 0));
const percent = (count: number) => (total.value ? Math.round((count / total.value) * 100) : 0);
const gradient = computed(() => {
  let end = 0;
  const stops = props.items.map((item, i) => {
    const start = end;
    end += (item.count / total.value) * 100;
    return `${colors[i % colors.length]} ${start}% ${end}%`;
  });
  return `conic-gradient(${stops.join(',')})`;
});
const fa = (v: number | string) => PersianUtils.toPersianDigits(v);
</script>

<template>
  <section class="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
    <div class="mb-3 flex items-baseline justify-between gap-2">
      <h3 class="text-sm font-bold text-slate-200">{{ title }}</h3>
      <span class="shrink-0 text-[10px] text-slate-500">{{ fa(items.length) }} دسته · {{ fa(total) }} مورد</span>
    </div>

    <div v-if="type === 'donut'" class="relative mx-auto mb-3 h-32 w-32 rounded-full" :style="{ background: gradient }">
      <div class="absolute inset-6 flex flex-col items-center justify-center rounded-full bg-slate-900">
        <strong class="text-base font-extrabold leading-none text-slate-100">{{ fa(total) }}</strong>
        <span class="mt-0.5 text-[9px] text-slate-500">مورد</span>
      </div>
    </div>

    <ul class="space-y-1">
      <li v-for="(item, i) in items" :key="item.label">
        <button
          type="button"
          class="relative w-full overflow-hidden rounded-lg border text-right transition"
          :class="selected === item.label
            ? 'border-amber-500/70 bg-amber-500/10'
            : 'border-slate-800/80 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-800/40'"
          :aria-pressed="selected === item.label"
          :title="`${item.label}: ${fa(item.count)} مورد (${fa(percent(item.count))}٪)`"
          @click="$emit('select', item.label)"
        >
          <span
            v-if="type === 'bar'"
            aria-hidden="true"
            class="absolute inset-y-1 right-1 rounded-md bg-amber-500/25"
            :style="{ width: `${(item.count / max) * 100}%`, maxWidth: 'calc(100% - 0.5rem)' }"
          ></span>
          <span class="relative flex items-center justify-between gap-2 px-2 py-1.5">
            <span class="flex min-w-0 items-center gap-1.5">
              <i
                v-if="type === 'donut'"
                class="h-2 w-2 shrink-0 rounded-full"
                :style="{ background: colors[i % colors.length] }"
              ></i>
              <span class="truncate text-[11px] text-slate-200">{{ fa(item.label) }}</span>
            </span>
            <span class="flex shrink-0 items-center gap-2 tabular-nums">
              <span class="text-[10px] text-slate-500">{{ fa(percent(item.count)) }}٪</span>
              <span class="min-w-6 rounded-md bg-slate-800/90 px-1.5 py-0.5 text-center text-[11px] font-bold text-amber-300">
                {{ fa(item.count) }}
              </span>
            </span>
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>
