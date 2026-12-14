<script setup lang="ts">
import { computed } from 'vue';
import { PersianUtils } from '../../services/PersianUtils.js';
import { Bucket } from '../../services/report/types.js';

const props = defineProps<{ title: string; items: Bucket[] }>();

const fa = (v: number | string) => PersianUtils.toPersianDigits(v);
const max = computed(() => Math.max(1, ...props.items.map((i) => i.count)));
const total = computed(() => props.items.reduce((sum, i) => sum + i.count, 0));
const barHeight = (count: number) => (count ? `${Math.max(8, (count / max.value) * 100)}%` : '0%');
</script>

<template>
  <section class="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
    <div class="mb-3 flex items-baseline justify-between gap-2">
      <h3 class="text-sm font-bold text-slate-200">{{ title }}</h3>
      <span class="shrink-0 text-[10px] text-slate-500">مجموع: {{ fa(total) }} مورد</span>
    </div>

    <ul class="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
      <li
        v-for="item in items"
        :key="item.label"
        class="min-w-0 rounded-lg border border-slate-800/80 bg-slate-950/40 px-1 pt-1.5 text-center"
        :title="`${item.label}: ${fa(item.count)} مورد`"
      >
        <span class="block whitespace-nowrap text-[10px] leading-tight text-slate-400">{{ item.label }}</span>
        <span class="mt-0.5 block text-xs font-extrabold" :class="item.count ? 'text-amber-300' : 'text-slate-600'">
          {{ fa(item.count) }}
        </span>
        <span class="mt-1 flex h-12 items-end justify-center">
          <span
            class="w-full rounded-t"
            :class="item.count ? 'bg-amber-500/80' : 'bg-slate-800'"
            :style="{ height: barHeight(item.count) }"
          ></span>
        </span>
      </li>
    </ul>
  </section>
</template>
