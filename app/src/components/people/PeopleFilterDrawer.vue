<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import {
  PeopleFilters,
  PEOPLE_SORT_OPTIONS,
  PERSON_ROLE_FILTER_OPTIONS,
  RATING_FILTER_OPTIONS,
  createDefaultPeopleFilters,
  countActivePeopleFilters
} from '../../services/PeopleFilters.js';
import { PersianUtils } from '../../services/PersianUtils.js';
import SvgIcon from '../common/SvgIcon.vue';

const props = defineProps<{
  open: boolean;
  genres: { id: number; name: string }[];
  filters: PeopleFilters;
}>();

const emit = defineEmits<{
  close: [];
  'update:filters': [filters: PeopleFilters];
}>();

const activeCount = computed(() => countActivePeopleFilters(props.filters));

function update(patch: Partial<PeopleFilters>): void {
  emit('update:filters', { ...props.filters, ...patch });
}

function reset(): void {
  emit('update:filters', { ...createDefaultPeopleFilters(), query: props.filters.query });
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.open) emit('close');
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-label="فیلترهای بازیگران و عوامل"
    @click.self="emit('close')"
  >
    <div class="flex h-full w-full max-w-md flex-col border-r border-slate-800 bg-slate-900 shadow-2xl">
      <div class="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <div class="flex items-center gap-2">
          <SvgIcon name="filter" size="18" className="text-amber-400" />
          <h2 class="text-sm font-bold text-slate-100">فیلترهای بازیگران و عوامل</h2>
          <span
            v-if="activeCount > 0"
            class="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300"
          >
            {{ PersianUtils.toPersianDigits(activeCount) }}
          </span>
        </div>
        <button
          type="button"
          class="text-slate-400 transition hover:text-slate-100"
          aria-label="بستن فیلترها"
          @click="emit('close')"
        >
          <SvgIcon name="close" size="20" />
        </button>
      </div>

      <div class="flex-1 space-y-6 overflow-y-auto px-4 py-5">
        <section class="space-y-2.5">
          <h3 class="text-xs font-bold text-slate-200">نقش</h3>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="option in PERSON_ROLE_FILTER_OPTIONS"
              :key="option.value"
              type="button"
              :aria-pressed="filters.role === option.value"
              :class="[
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                filters.role === option.value
                  ? 'border-amber-400 bg-amber-400/15 font-bold text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              ]"
              @click="update({ role: option.value })"
            >
              {{ option.label }}
            </button>
          </div>
        </section>

        <section class="space-y-2.5">
          <h3 class="text-xs font-bold text-slate-200">نوع اثر</h3>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="option in [
                { value: 'all', label: 'همه' },
                { value: 'movie', label: 'فیلم' },
                { value: 'tv', label: 'سریال' }
              ]"
              :key="option.value"
              type="button"
              :aria-pressed="filters.type === option.value"
              :class="[
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                filters.type === option.value
                  ? 'border-amber-400 bg-amber-400/15 font-bold text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              ]"
              @click="update({ type: option.value as PeopleFilters['type'] })"
            >
              {{ option.label }}
            </button>
          </div>
        </section>

        <section class="space-y-2.5">
          <h3 class="text-xs font-bold text-slate-200">ژانر</h3>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              :aria-pressed="filters.genreId === null"
              :class="[
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                filters.genreId === null
                  ? 'border-amber-400 bg-amber-400/15 font-bold text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              ]"
              @click="update({ genreId: null })"
            >
              همه ژانرها
            </button>
            <button
              v-for="genre in genres"
              :key="genre.id"
              type="button"
              :aria-pressed="filters.genreId === genre.id"
              :class="[
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                filters.genreId === genre.id
                  ? 'border-amber-400 bg-amber-400/15 font-bold text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              ]"
              @click="update({ genreId: genre.id })"
            >
              {{ genre.name }}
            </button>
          </div>
        </section>

        <section class="space-y-2.5">
          <h3 class="text-xs font-bold text-slate-200">حداقل میانگین امتیاز</h3>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="option in RATING_FILTER_OPTIONS"
              :key="option.value"
              type="button"
              :aria-pressed="filters.minRating === option.value"
              :class="[
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                filters.minRating === option.value
                  ? 'border-amber-400 bg-amber-400/15 font-bold text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              ]"
              @click="update({ minRating: option.value })"
            >
              {{ option.label }}
            </button>
          </div>
        </section>

        <section class="space-y-2.5">
          <h3 class="text-xs font-bold text-slate-200">مرتب‌سازی</h3>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="option in PEOPLE_SORT_OPTIONS"
              :key="option.value"
              type="button"
              :aria-pressed="filters.sort === option.value"
              :class="[
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                filters.sort === option.value
                  ? 'border-amber-400 bg-amber-400/15 font-bold text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              ]"
              @click="update({ sort: option.value })"
            >
              {{ option.label }}
            </button>
          </div>
        </section>
      </div>

      <div class="flex items-center gap-3 border-t border-slate-800 px-4 py-4">
        <button
          type="button"
          class="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-slate-800"
          @click="reset"
        >
          حذف فیلترها
        </button>
        <button
          type="button"
          class="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
          @click="emit('close')"
        >
          نمایش نتایج
        </button>
      </div>
    </div>
  </div>
</template>
