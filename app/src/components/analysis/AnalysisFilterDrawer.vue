<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue';
import { PersianUtils } from '../../services/PersianUtils.js';
import SvgIcon from '../common/SvgIcon.vue';
import SearchableDropdown from '../common/SearchableDropdown.vue';
import {
  AnalysisFilters,
  countActiveAnalysisFilters,
  createDefaultAnalysisFilters,
  formatDurationLabel
} from './analysisFilters.js';

const props = defineProps<{ open: boolean; resultCount: number }>();
const emit = defineEmits<{ (e: 'close'): void }>();
const filters = defineModel<AnalysisFilters>({ required: true });

const viewSteps = [0, 100, 500, 1000, 5000, 10_000, 50_000, 100_000, 500_000, 1_000_000];
const likeSteps = [0, 10, 50, 100, 500, 1000, 5000, 10_000, 50_000, 100_000];
const dislikeSteps = [0, 10, 50, 100, 500, 1000, 5000, 10_000, 50_000];
const durationSteps = [0, 60, 180, 300, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200];

type DropdownOption = { value: number; label: string; keywords?: string };

function compactNumber(value: number): string {
  const trim = (n: number): string => n.toFixed(1).replace(/\.0$/, '');
  if (value >= 1_000_000) return `${trim(value / 1_000_000)} میلیون`;
  if (value >= 1000) return `${trim(value / 1000)} هزار`;
  return String(value);
}

function atLeastLabel(value: number): string {
  return value === 0 ? 'بدون محدودیت' : `${PersianUtils.toPersianDigits(compactNumber(value))} یا بیشتر`;
}

function atMostLabel(value: number): string {
  return value === 0 ? 'بدون محدودیت' : `${PersianUtils.toPersianDigits(compactNumber(value))} یا کمتر`;
}

function numberOptions(
  steps: number[],
  label: (value: number) => string
): DropdownOption[] {
  return steps.map((value) => ({
    value,
    label: label(value),
    keywords: value === 0 ? 'همه هر بدون محدودیت' : PersianUtils.toPersianDigits(value)
  }));
}

const viewOptions = numberOptions(viewSteps, atLeastLabel);
const likeOptions = numberOptions(likeSteps, atLeastLabel);
const dislikeOptions = numberOptions(dislikeSteps, atMostLabel);

function durationOptions(label: (value: number) => string): DropdownOption[] {
  return durationSteps.map((value) => ({
    value,
    label: label(value),
    keywords: value === 0 ? 'همه هر بدون محدودیت' : PersianUtils.toPersianDigits(value)
  }));
}

const minDurationOptions = durationOptions((value) =>
  value === 0 ? 'بدون محدودیت' : `${formatDurationLabel(value)} یا بیشتر`
);
const maxDurationOptions = durationOptions((value) =>
  value === 0 ? 'بدون محدودیت' : `${formatDurationLabel(value)} یا کمتر`
);

const activeCount = computed(() => countActiveAnalysisFilters(filters.value));

function setFilter(key: keyof AnalysisFilters, value: string | number | null): void {
  filters.value = { ...filters.value, [key]: Number(value ?? 0) };
}

function reset(): void {
  filters.value = createDefaultAnalysisFilters();
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.open) emit('close');
}

watch(
  () => props.open,
  (isOpen) => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
  }
);

onMounted(() => window.addEventListener('keydown', handleKeydown));
onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  document.body.style.overflow = '';
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm sm:items-stretch sm:justify-end"
      @click.self="emit('close')"
    >
      <div
        class="flex max-h-[92vh] w-full flex-col rounded-t-3xl border border-slate-800 bg-slate-900 sm:h-full sm:max-h-none sm:max-w-md sm:rounded-none"
        role="dialog"
        aria-modal="true"
        aria-label="فیلتر تحلیل‌ها"
      >
        <div class="flex items-center justify-between gap-2 border-b border-slate-800 p-4">
          <div class="flex min-w-0 items-center gap-2">
            <SvgIcon name="filter" size="18" class-name="text-amber-400" />
            <h3 class="truncate text-base font-bold text-slate-100">فیلتر تحلیل‌ها</h3>
          </div>
          <div class="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              class="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              :disabled="activeCount === 0"
              title="ریست فیلترها"
              @click="reset"
            >
              <SvgIcon name="reset" size="13" />
              <span>ریست</span>
            </button>
            <button
              type="button"
              class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              aria-label="بستن"
              @click="emit('close')"
            >
              <SvgIcon name="close" size="18" />
            </button>
          </div>
        </div>

        <div class="flex-1 space-y-5 overflow-y-auto p-4 pb-6">
          <div class="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
            <p class="text-[11px] leading-relaxed text-slate-400">
              این فیلترها بر اساس آمار بازدید، لایک و دیسلایک سرویس Return YouTube Dislike و مدت ویدیو عمل می‌کنند.
              ویدیوهایی که هنوز آمار یا مدتشان ثبت نشده، هنگام فعال بودن این فیلترها نمایش داده نمی‌شوند.
            </p>
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="analysis-filter-views">حداقل بازدید</label>
            <SearchableDropdown
              id="analysis-filter-views"
              :active="props.open"
              :model-value="filters.minViews"
              :options="viewOptions"
              placeholder="بدون محدودیت"
              search-placeholder="جستجوی بازدید..."
              aria-label="حداقل بازدید"
              @update:model-value="setFilter('minViews', $event)"
            />
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="analysis-filter-likes">حداقل لایک</label>
            <SearchableDropdown
              id="analysis-filter-likes"
              :active="props.open"
              :model-value="filters.minLikes"
              :options="likeOptions"
              placeholder="بدون محدودیت"
              search-placeholder="جستجوی تعداد لایک..."
              aria-label="حداقل لایک"
              @update:model-value="setFilter('minLikes', $event)"
            />
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="analysis-filter-dislikes">حداکثر دیسلایک</label>
            <SearchableDropdown
              id="analysis-filter-dislikes"
              :active="props.open"
              :model-value="filters.maxDislikes"
              :options="dislikeOptions"
              placeholder="بدون محدودیت"
              search-placeholder="جستجوی تعداد دیسلایک..."
              aria-label="حداکثر دیسلایک"
              @update:model-value="setFilter('maxDislikes', $event)"
            />
          </div>

          <div class="space-y-3 border-t border-slate-800 pt-4">
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="analysis-filter-min-duration">حداقل مدت</label>
              <SearchableDropdown
                id="analysis-filter-min-duration"
                :active="props.open"
                :model-value="filters.minDuration"
                :options="minDurationOptions"
                placeholder="بدون محدودیت"
                search-placeholder="جستجوی مدت..."
                aria-label="حداقل مدت ویدیو"
                @update:model-value="setFilter('minDuration', $event)"
              />
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="analysis-filter-max-duration">حداکثر مدت</label>
              <SearchableDropdown
                id="analysis-filter-max-duration"
                :active="props.open"
                :model-value="filters.maxDuration"
                :options="maxDurationOptions"
                placeholder="بدون محدودیت"
                search-placeholder="جستجوی مدت..."
                aria-label="حداکثر مدت ویدیو"
                @update:model-value="setFilter('maxDuration', $event)"
              />
            </div>
          </div>
        </div>

        <div class="border-t border-slate-800 p-4">
          <button
            type="button"
            class="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-600"
            @click="emit('close')"
          >
            نمایش {{ PersianUtils.toPersianDigits(resultCount) }} تحلیل
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
