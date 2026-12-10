<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue';
import { useCalendarFilterStore } from '../../stores/calendarFilterStore.js';
import { useCalendarStore } from '../../stores/calendarStore.js';
import { useFilterStore } from '../../stores/filterStore.js';
import { PersianUtils } from '../../services/PersianUtils.js';
import SvgIcon from '../common/SvgIcon.vue';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: 'close'): void }>();

const filterStore = useCalendarFilterStore();
const calendarStore = useCalendarStore();
const catalogStore = useFilterStore();

const releaseTypes = [
  { key: 'theatrical', label: 'اکران سینما' },
  { key: 'digital', label: 'انتشار دیجیتال' },
  { key: 'physical', label: 'دیسک / فیزیکی' },
  { key: 'premiere', label: 'افتتاحیه' },
  { key: 'tv', label: 'پخش تلویزیونی' }
];
const voteSteps = [0, 10, 50, 100, 500, 1000];
const popularitySteps = [0, 5, 10, 25, 50, 100, 250];
const imdbSteps = [0, 5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
const criticScoreSteps = [0, 50, 60, 70, 75, 80, 85, 90];
const viewSteps = [0, 100, 1000, 10_000, 100_000, 1_000_000];
const likeSteps = [0, 100, 500, 1000, 5000, 10_000, 50_000];
const dislikeSteps = [0, 100, 500, 1000, 5000, 10_000];
const trailerRatingSteps = [0, 2, 3, 3.5, 4, 4.5];
const selectClass =
  'w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500';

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

function imdbLabel(value: number): string {
  return value === 0 ? 'بدون محدودیت' : `${PersianUtils.toPersianDigits(value)} از ۱۰ یا بیشتر`;
}

function percentLabel(value: number): string {
  return value === 0 ? 'بدون محدودیت' : `${PersianUtils.toPersianDigits(value)}٪ یا بیشتر`;
}

function handleKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && props.open) emit('close');
}

watch(
  () => props.open,
  (isOpen) => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    if (isOpen) catalogStore.loadFacets();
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
      class="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/60 backdrop-blur-sm"
      @click.self="emit('close')"
    >
      <div
        class="flex w-full max-h-[92vh] flex-col rounded-t-3xl border border-slate-800 bg-slate-900 sm:h-full sm:max-h-none sm:max-w-md sm:rounded-none"
        role="dialog"
        aria-modal="true"
        aria-label="فیلتر تقویم"
      >
        <div class="flex items-center justify-between gap-2 border-b border-slate-800 p-4">
          <div class="flex min-w-0 items-center gap-2">
            <SvgIcon name="filter" size="18" class-name="text-amber-400" />
            <h3 class="truncate text-base font-bold text-slate-100">فیلتر تقویم</h3>
          </div>
          <div class="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              @click="filterStore.reset()"
              :disabled="!filterStore.hasActiveFilters"
              class="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              title="ریست فیلترها"
            >
              <SvgIcon name="reset" size="13" />
              <span>ریست فیلتر</span>
            </button>
            <button
              type="button"
              @click="emit('close')"
              class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              aria-label="بستن"
            >
              <SvgIcon name="close" size="18" />
            </button>
          </div>
        </div>

        <div class="flex-1 space-y-5 overflow-y-auto p-4">
          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400">ژانر (هرکدام از موارد انتخابی)</label>
            <div class="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto p-0.5">
              <button
                v-for="genre in catalogStore.dictionaries.genres"
                :key="genre.id"
                type="button"
                @click="filterStore.toggleGenre(genre.id)"
                class="rounded-lg border px-2.5 py-1.5 text-xs font-medium transition"
                :class="
                  filterStore.filters.genres.includes(genre.id)
                    ? 'border-amber-500 bg-amber-500 font-bold text-slate-950'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                "
              >
                {{ genre.name }}
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="cal-filter-language">زبان</label>
            <select id="cal-filter-language" v-model="filterStore.filters.language" :class="selectClass">
              <option value="">همه زبان‌ها</option>
              <option v-for="l in catalogStore.dictionaries.languages" :key="l.code" :value="l.code">{{ l.name }}</option>
            </select>
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="cal-filter-country">کشور سازنده</label>
            <select id="cal-filter-country" v-model="filterStore.filters.country" :class="selectClass">
              <option value="">همه کشورها</option>
              <option v-for="c in catalogStore.dictionaries.countries" :key="c.code" :value="c.code">{{ c.name }}</option>
            </select>
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="cal-filter-provider">پلتفرم پخش</label>
            <select id="cal-filter-provider" v-model="filterStore.filters.providerId" :class="selectClass">
              <option :value="null">همه پلتفرم‌ها</option>
              <option v-for="p in catalogStore.dictionaries.providers" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="cal-filter-release">نوع انتشار</label>
            <select id="cal-filter-release" v-model="filterStore.filters.releaseType" :class="selectClass">
              <option value="">همه انواع</option>
              <option v-for="t in releaseTypes" :key="t.key" :value="t.key">{{ t.label }}</option>
            </select>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs font-bold">
              <label class="text-slate-400" for="cal-filter-rating">حداقل امتیاز</label>
              <span class="text-amber-400">{{ PersianUtils.toPersianDigits(filterStore.filters.minRating) }}</span>
            </div>
            <input
              id="cal-filter-rating"
              v-model.number="filterStore.filters.minRating"
              type="range"
              min="0"
              max="9"
              step="0.5"
              class="w-full cursor-pointer accent-amber-500"
            />
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="cal-filter-votes">حداقل تعداد رأی</label>
            <select id="cal-filter-votes" v-model.number="filterStore.filters.minVotes" :class="selectClass">
              <option v-for="v in voteSteps" :key="v" :value="v">
                {{ v === 0 ? 'بدون محدودیت' : PersianUtils.toPersianDigits(v) + '+' }}
              </option>
            </select>
          </div>

          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-400" for="cal-filter-popularity">حداقل محبوبیت (TMDB)</label>
            <select id="cal-filter-popularity" v-model.number="filterStore.filters.minPopularity" :class="selectClass">
              <option v-for="p in popularitySteps" :key="p" :value="p">{{ atLeastLabel(p) }}</option>
            </select>
          </div>

          <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <SvgIcon name="star" size="13" class-name="text-amber-400" />
                <span>امتیازهای جهانی (OMDb)</span>
              </span>
              <span class="text-[10px] text-slate-500">اختیاری</span>
            </div>

            <div class="space-y-1">
              <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-imdb">حداقل امتیاز IMDb</label>
              <select
                id="cal-filter-imdb"
                v-model.number="filterStore.filters.minImdbRating"
                :class="selectClass"
              >
                <option v-for="v in imdbSteps" :key="v" :value="v">{{ imdbLabel(v) }}</option>
              </select>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-rt">حداقل Rotten Tomatoes</label>
                <select id="cal-filter-rt" v-model.number="filterStore.filters.minRtScore" :class="selectClass">
                  <option v-for="v in criticScoreSteps" :key="v" :value="v">{{ percentLabel(v) }}</option>
                </select>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-metascore">حداقل Metacritic</label>
                <select id="cal-filter-metascore" v-model.number="filterStore.filters.minMetascore" :class="selectClass">
                  <option v-for="v in criticScoreSteps" :key="v" :value="v">{{ percentLabel(v) }}</option>
                </select>
              </div>
            </div>

            <p class="text-[10px] leading-relaxed text-slate-500">
              امتیاز Rotten Tomatoes از نظر منتقدان و Metacritic از میانگین نقدهاست. عنوان‌های بدون این داده‌ها هنگام فعال بودن این فیلترها نمایش داده نمی‌شوند.
            </p>
          </div>

          <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <SvgIcon name="play" size="13" class-name="text-amber-400" />
                <span>آمار تریلر یوتیوب</span>
              </span>
              <span class="text-[10px] text-slate-500">اختیاری</span>
            </div>

            <p
              v-if="!calendarStore.statsAvailable"
              class="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[10px] leading-relaxed text-amber-200"
            >
              آمار تریلر هنوز برای این دوره منتشر نشده است؛ با فعال بودن این فیلترها ممکن است عنوانی نمایش داده نشود.
            </p>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-views">حداقل بازدید</label>
                <select
                  id="cal-filter-trailer-views"
                  v-model.number="filterStore.filters.minTrailerViews"
                  :class="selectClass"
                >
                  <option v-for="v in viewSteps" :key="v" :value="v">{{ atLeastLabel(v) }}</option>
                </select>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-likes">حداقل لایک</label>
                <select
                  id="cal-filter-trailer-likes"
                  v-model.number="filterStore.filters.minTrailerLikes"
                  :class="selectClass"
                >
                  <option v-for="v in likeSteps" :key="v" :value="v">{{ atLeastLabel(v) }}</option>
                </select>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-dislikes">حداکثر دیسلایک</label>
                <select
                  id="cal-filter-trailer-dislikes"
                  v-model.number="filterStore.filters.maxTrailerDislikes"
                  :class="selectClass"
                >
                  <option v-for="v in dislikeSteps" :key="v" :value="v">{{ atMostLabel(v) }}</option>
                </select>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-rating">حداقل امتیاز تریلر</label>
                <select
                  id="cal-filter-trailer-rating"
                  v-model.number="filterStore.filters.minTrailerRating"
                  :class="selectClass"
                >
                  <option v-for="v in trailerRatingSteps" :key="v" :value="v">{{ atLeastLabel(v) }}</option>
                </select>
              </div>
            </div>

            <p class="text-[10px] leading-relaxed text-slate-500">
              آمار از تریلر اصلی یوتیوب گرفته می‌شود. تعداد دیسلایک و امتیاز تریلر تخمینی هستند.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            :aria-checked="filterStore.filters.hasTrailer"
            @click="filterStore.filters.hasTrailer = !filterStore.filters.hasTrailer"
            class="flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-right transition"
            :class="
              filterStore.filters.hasTrailer
                ? 'border-amber-500/40 bg-amber-500/10'
                : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
            "
          >
            <span class="flex min-w-0 items-center gap-2.5">
              <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition"
                :class="
                  filterStore.filters.hasTrailer
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-slate-800 text-slate-400'
                "
              >
                <SvgIcon name="play" size="15" />
              </span>
              <span class="min-w-0">
                <span
                  class="block text-xs font-bold"
                  :class="filterStore.filters.hasTrailer ? 'text-amber-200' : 'text-slate-200'"
                >
                  فقط عناوین دارای تریلر
                </span>
                <span class="mt-0.5 block text-[10px] leading-relaxed text-slate-400">
                  آثاری که تریلر رسمی دارند نمایش داده می‌شوند.
                </span>
              </span>
            </span>

            <span
              class="relative h-6 w-11 shrink-0 rounded-full transition-colors"
              :class="filterStore.filters.hasTrailer ? 'bg-amber-500' : 'bg-slate-700'"
              aria-hidden="true"
            >
              <span
                class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all"
                :class="filterStore.filters.hasTrailer ? 'right-0.5' : 'right-[22px]'"
              ></span>
            </span>
          </button>
        </div>

        <div class="border-t border-slate-800 p-4">
          <button
            type="button"
            @click="emit('close')"
            class="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-600"
          >
            نمایش {{ PersianUtils.toPersianDigits(calendarStore.visibleItems.length) }} عنوان
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
