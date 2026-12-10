<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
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
const viewSteps = [
  0,
  100,
  1000,
  10_000,
  100_000,
  1_000_000,
  5_000_000,
  10_000_000,
  15_000_000,
  20_000_000,
  30_000_000,
  50_000_000,
  70_000_000,
  100_000_000
];
const likeSteps = [
  0,
  100,
  500,
  1000,
  5000,
  10_000,
  50_000,
  100_000,
  200_000,
  300_000,
  500_000,
  700_000,
  1_000_000,
  5_000_000,
  10_000_000,
  15_000_000,
  20_000_000,
  30_000_000,
  50_000_000,
  70_000_000,
  100_000_000
];
const dislikeSteps = [
  0,
  100,
  500,
  1000,
  5000,
  10_000,
  50_000,
  100_000,
  200_000,
  300_000,
  500_000,
  700_000,
  1_000_000,
  5_000_000,
  10_000_000,
  15_000_000,
  20_000_000,
  30_000_000,
  50_000_000,
  70_000_000,
  100_000_000
];
const trailerRatingSteps = [0, 2, 3, 3.5, 4, 4.5];

const selectClass =
  'w-full appearance-none rounded-xl border px-3 py-2.5 text-xs font-medium focus:outline-none focus:border-amber-500';
const selectIdle = 'border-slate-800 bg-slate-950 text-slate-200';
const selectActive = 'border-amber-500/50 bg-amber-500/10 text-amber-200 font-bold';

/** Selected values get a warm outline so it is obvious a filter is on. */
function selectClassFor(value: unknown): string {
  const isActive = value !== '' && value !== null && value !== undefined && value !== 0;
  return `${selectClass} ${isActive ? selectActive : selectIdle}`;
}
const chipBase =
  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition';
const chipOff = 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200';
const chipOn =
  'border-amber-400 bg-amber-400/15 text-amber-200 font-bold shadow-[inset_0_0_0_1px_rgba(251,191,36,0.35)]';

const activeTab = ref<'general' | 'trailer'>('general');

/** Number of active filters that belong to the trailer tab. */
const trailerFilterCount = computed<number>(() => {
  const f = filterStore.filters;
  let count = 0;
  if (f.hasTrailer) count++;
  if (f.minTrailerViews > 0) count++;
  if (f.minTrailerLikes > 0) count++;
  if (f.maxTrailerDislikes > 0) count++;
  if (f.minTrailerRating > 0) count++;
  return count;
});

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
        <!-- Header -->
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
              <span>ریست</span>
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

        <!-- Section tabs: general filters vs. YouTube trailer filters -->
        <div class="border-b border-slate-800 px-4 pt-3">
          <div
            class="flex gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1"
            role="tablist"
            aria-label="بخش‌های فیلتر"
          >
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'general'"
              @click="activeTab = 'general'"
              class="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-bold transition sm:text-xs"
              :class="
                activeTab === 'general'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              "
            >
              <SvgIcon name="filter" size="13" />
              <span>فیلترها</span>
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'trailer'"
              @click="activeTab = 'trailer'"
              class="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-bold transition sm:text-xs"
              :class="
                activeTab === 'trailer'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              "
            >
              <SvgIcon name="play" size="13" />
              <span>تریلر یوتیوب</span>
              <span
                v-if="trailerFilterCount > 0"
                class="rounded-full px-1.5 text-[10px] leading-4"
                :class="activeTab === 'trailer' ? 'bg-slate-950/80 text-amber-300' : 'bg-amber-500 text-slate-950'"
              >
                {{ PersianUtils.toPersianDigits(trailerFilterCount) }}
              </span>
            </button>
          </div>
        </div>

        <div class="flex-1 space-y-5 overflow-y-auto p-4 pb-6">
          <!-- ============ General filters ============ -->
          <template v-if="activeTab === 'general'">
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-language">زبان</label>
              <select
                id="cal-filter-language"
                v-model="filterStore.filters.language"
                :class="selectClassFor(filterStore.filters.language)"
              >
                <option value="">همه زبان‌ها</option>
                <option v-for="l in catalogStore.dictionaries.languages" :key="l.code" :value="l.code">
                  {{ l.name }}
                </option>
              </select>
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-country">کشور سازنده</label>
              <select
                id="cal-filter-country"
                v-model="filterStore.filters.country"
                :class="selectClassFor(filterStore.filters.country)"
              >
                <option value="">همه کشورها</option>
                <option v-for="c in catalogStore.dictionaries.countries" :key="c.code" :value="c.code">
                  {{ c.name }}
                </option>
              </select>
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-provider">پلتفرم پخش</label>
              <select
                id="cal-filter-provider"
                v-model="filterStore.filters.providerId"
                :class="selectClassFor(filterStore.filters.providerId)"
              >
                <option :value="null">همه پلتفرم‌ها</option>
                <option v-for="p in catalogStore.dictionaries.providers" :key="p.id" :value="p.id">
                  {{ p.name }}
                </option>
              </select>
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-release">نوع انتشار</label>
              <select
                id="cal-filter-release"
                v-model="filterStore.filters.releaseType"
                :class="selectClassFor(filterStore.filters.releaseType)"
              >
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
              <select
                id="cal-filter-votes"
                v-model.number="filterStore.filters.minVotes"
                :class="selectClassFor(filterStore.filters.minVotes)"
              >
                <option v-for="v in voteSteps" :key="v" :value="v">
                  {{ v === 0 ? 'بدون محدودیت' : PersianUtils.toPersianDigits(v) + '+' }}
                </option>
              </select>
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-popularity">حداقل محبوبیت</label>
              <select
                id="cal-filter-popularity"
                v-model.number="filterStore.filters.minPopularity"
                :class="selectClassFor(filterStore.filters.minPopularity)"
              >
                <option v-for="p in popularitySteps" :key="p" :value="p">{{ atLeastLabel(p) }}</option>
              </select>
            </div>

            <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
              <div class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                  <SvgIcon name="star" size="13" class-name="text-amber-400" />
                  <span>امتیازهای جهانی</span>
                </span>
                <span class="text-[10px] text-slate-500">اختیاری</span>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-imdb">حداقل امتیاز IMDb</label>
                <select
                  id="cal-filter-imdb"
                  v-model.number="filterStore.filters.minImdbRating"
                  :class="selectClassFor(filterStore.filters.minImdbRating)"
                >
                  <option v-for="v in imdbSteps" :key="v" :value="v">{{ imdbLabel(v) }}</option>
                </select>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div class="space-y-1">
                  <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-rt">
                    حداقل Rotten Tomatoes
                  </label>
                  <select
                    id="cal-filter-rt"
                    v-model.number="filterStore.filters.minRtScore"
                    :class="selectClassFor(filterStore.filters.minRtScore)"
                  >
                    <option v-for="v in criticScoreSteps" :key="v" :value="v">{{ percentLabel(v) }}</option>
                  </select>
                </div>

                <div class="space-y-1">
                  <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-metascore">
                    حداقل Metacritic
                  </label>
                  <select
                    id="cal-filter-metascore"
                    v-model.number="filterStore.filters.minMetascore"
                    :class="selectClassFor(filterStore.filters.minMetascore)"
                  >
                    <option v-for="v in criticScoreSteps" :key="v" :value="v">{{ percentLabel(v) }}</option>
                  </select>
                </div>
              </div>

              <p class="text-[10px] leading-relaxed text-slate-500">
                Rotten Tomatoes از نظر منتقدان و Metacritic از میانگین نقدهاست. عنوان‌های بدون این داده‌ها هنگام فعال بودن این فیلترها نمایش داده نمی‌شوند.
              </p>
            </div>

            <!-- Genres are intentionally the last block: the list is long. -->
            <div class="space-y-2 border-t border-slate-800 pt-4">
              <div class="flex items-center justify-between gap-2">
                <label class="block text-xs font-bold text-slate-400">ژانر</label>
                <span class="text-[10px] text-slate-500">هرکدام از موارد انتخابی</span>
              </div>
              <div class="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto p-0.5">
                <button
                  v-for="genre in catalogStore.dictionaries.genres"
                  :key="genre.id"
                  type="button"
                  :aria-pressed="filterStore.filters.genres.includes(genre.id)"
                  @click="filterStore.toggleGenre(genre.id)"
                  :class="[chipBase, filterStore.filters.genres.includes(genre.id) ? chipOn : chipOff]"
                >
                  <SvgIcon
                    v-if="filterStore.filters.genres.includes(genre.id)"
                    name="check"
                    size="11"
                    class-name="shrink-0"
                  />
                  <span>{{ genre.name }}</span>
                </button>
              </div>
            </div>
          </template>

          <!-- ============ YouTube trailer filters ============ -->
          <template v-else>
            <div class="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
              <p class="text-[11px] leading-relaxed text-slate-400">
                این فیلترها فقط بر اساس آمار تریلر اصلی یوتیوب عمل می‌کنند و از فیلترهای عمومی جدا هستند.
                تعداد دیسلایک و امتیاز تریلر تخمینی‌اند.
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
                    filterStore.filters.hasTrailer ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-400'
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
                  :class="filterStore.filters.hasTrailer ? 'right-[22px]' : 'right-0.5'"
                ></span>
              </span>
            </button>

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
                  :class="selectClassFor(filterStore.filters.minTrailerViews)"
                >
                  <option v-for="v in viewSteps" :key="v" :value="v">{{ atLeastLabel(v) }}</option>
                </select>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-likes">حداقل لایک</label>
                <select
                  id="cal-filter-trailer-likes"
                  v-model.number="filterStore.filters.minTrailerLikes"
                  :class="selectClassFor(filterStore.filters.minTrailerLikes)"
                >
                  <option v-for="v in likeSteps" :key="v" :value="v">{{ atLeastLabel(v) }}</option>
                </select>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-dislikes">حداکثر دیسلایک</label>
                <select
                  id="cal-filter-trailer-dislikes"
                  v-model.number="filterStore.filters.maxTrailerDislikes"
                  :class="selectClassFor(filterStore.filters.maxTrailerDislikes)"
                >
                  <option v-for="v in dislikeSteps" :key="v" :value="v">{{ atMostLabel(v) }}</option>
                </select>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-rating">حداقل امتیاز تریلر</label>
                <select
                  id="cal-filter-trailer-rating"
                  v-model.number="filterStore.filters.minTrailerRating"
                  :class="selectClassFor(filterStore.filters.minTrailerRating)"
                >
                  <option v-for="v in trailerRatingSteps" :key="v" :value="v">{{ atLeastLabel(v) }}</option>
                </select>
              </div>
            </div>
          </template>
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
