<script setup lang="ts">
import { computed } from 'vue';
import { PersianUtils } from '../../services/PersianUtils.js';
import { Bucket } from '../../services/report/types.js';

const props = defineProps<{ title: string; items: Bucket[] }>();

const fa = (v: number | string) => PersianUtils.toPersianDigits(v);
const max = computed(() => Math.max(1, ...props.items.map((i) => i.count)));
const total = computed(() => props.items.reduce((sum, i) => sum + i.count, 0));
const barHeight = (count: number) => (count ? `${Math.max(6, (count / max.value) * 100)}%` : '0%');
</script>

<template>
  <section class="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
    <div class="mb-3 flex items-baseline justify-between gap-2">
      <h3 class="text-sm font-bold text-slate-200">{{ title }}</h3>
      <span class="shrink-0 text-[10px] text-slate-500">مجموع: {{ fa(total) }} مورد</span>
    </div>

    <ul class="grid grid-cols-4 gap-x-1 gap-y-3 sm:grid-cols-6 lg:grid-cols-12">
      <li v-for="item in items" :key="item.label" class="flex min-w-0 flex-col items-center">
        <span class="text-[11px] font-extrabold" :class="item.count ? 'text-amber-300' : 'text-slate-600'">
          {{ fa(item.count) }}
        </span>
        <span class="mt-1 flex h-20 w-full items-end justify-center border-b border-slate-800">
          <span
            class="w-3/5 rounded-t bg-amber-500/80"
            :class="item.count ? '' : 'bg-slate-800'"
            :style="{ height: barHeight(item.count) }"
          ></span>
        </span>
        <span class="mt-1.5 max-w-full whitespace-nowrap text-[10px] leading-tight text-slate-400" :title="item.label">
          {{ item.label }}
        </span>
      </li>
    </ul>
  </section>
</template>
