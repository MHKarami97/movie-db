<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useCalendarFilterStore } from '../../stores/calendarFilterStore.js';
import { useCalendarStore } from '../../stores/calendarStore.js';
import { useFilterStore } from '../../stores/filterStore.js';
import { PersianUtils } from '../../services/PersianUtils.js';
import SvgIcon from '../common/SvgIcon.vue';
import SearchableDropdown from '../common/SearchableDropdown.vue';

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

type DropdownOption = {
  value: string | number | null;
  label: string;
  hint?: string;
  keywords?: string;
  isDefault?: boolean;
};

const languageOptions = computed<DropdownOption[]>(() => [
  { value: '', label: 'همه زبان‌ها', keywords: 'همه هر', isDefault: true },
  ...catalogStore.dictionaries.languages.map((l) => ({
    value: l.code,
    label: l.name,
    hint: l.name !== l.code ? l.code.toUpperCase() : undefined,
    keywords: l.code
  }))
]);

const countryOptions = computed<DropdownOption[]>(() => [
  { value: '', label: 'همه کشورها', keywords: 'همه هر', isDefault: true },
  ...catalogStore.dictionaries.countries.map((c) => ({
    value: c.code,
    label: c.name,
    hint: c.code,
    keywords: c.code
  }))
]);

const providerOptions = computed<DropdownOption[]>(() => [
  { value: null, label: 'همه پلتفرم‌ها', keywords: 'همه هر', isDefault: true },
  ...catalogStore.dictionaries.providers.map((p) => ({ value: p.id, label: p.name }))
]);

const releaseTypeOptions: DropdownOption[] = [
  { value: '', label: 'همه انواع', keywords: 'همه هر', isDefault: true },
  ...releaseTypes.map((t) => ({ value: t.key, label: t.label }))
];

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

/** Build searchable options for the numeric "at least / at most" steps. */
function numberOptions(
  steps: number[],
  label: (value: number) => string,
  keywords: (value: number) => string
): DropdownOption[] {
  return steps.map((v) => ({
    value: v,
    label: label(v),
    keywords: v === 0 ? 'همه هر بدون محدودیت' : keywords(v)
  }));
}

const voteOptions = numberOptions(voteSteps, atLeastLabel, (v) => PersianUtils.toPersianDigits(v));
const popularityOptions = numberOptions(popularitySteps, atLeastLabel, (v) =>
  PersianUtils.toPersianDigits(v)
);
const imdbOptions = numberOptions(imdbSteps, imdbLabel, (v) => `imdb ${PersianUtils.toPersianDigits(v)}`);
const criticOptions = numberOptions(criticScoreSteps, percentLabel, (v) =>
  `${PersianUtils.toPersianDigits(v)} درصد`
);
const viewOptions = numberOptions(viewSteps, atLeastLabel, (v) => PersianUtils.toPersianDigits(v));
const likeOptions = numberOptions(likeSteps, atLeastLabel, (v) => PersianUtils.toPersianDigits(v));
const dislikeOptions = numberOptions(dislikeSteps, atMostLabel, (v) => PersianUtils.toPersianDigits(v));
const trailerRatingOptions = numberOptions(trailerRatingSteps, atLeastLabel, (v) =>
  `${PersianUtils.toPersianDigits(v)} امتیاز`
);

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
              <SearchableDropdown
                id="cal-filter-language" :active="props.open"
                v-model="filterStore.filters.language"
                :options="languageOptions"
                placeholder="همه زبان‌ها"
                search-placeholder="جستجوی زبان..."
                empty-text="زبانی با این نام پیدا نشد"
                aria-label="زبان"
              />
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-country">کشور سازنده</label>
              <SearchableDropdown
                id="cal-filter-country" :active="props.open"
                v-model="filterStore.filters.country"
                :options="countryOptions"
                placeholder="همه کشورها"
                search-placeholder="جستجوی کشور..."
                empty-text="کشوری با این نام پیدا نشد"
                aria-label="کشور سازنده"
              />
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-provider">پلتفرم پخش</label>
              <SearchableDropdown
                id="cal-filter-provider" :active="props.open"
                v-model="filterStore.filters.providerId"
                :options="providerOptions"
                placeholder="همه پلتفرم‌ها"
                search-placeholder="جستجوی پلتفرم..."
                empty-text="پلتفرمی با این نام پیدا نشد"
                aria-label="پلتفرم پخش"
              />
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-release">نوع انتشار</label>
              <SearchableDropdown
                id="cal-filter-release" :active="props.open"
                v-model="filterStore.filters.releaseType"
                :options="releaseTypeOptions"
                placeholder="همه انواع"
                search-placeholder="جستجوی نوع انتشار..."
                aria-label="نوع انتشار"
              />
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
              <SearchableDropdown
                id="cal-filter-votes" :active="props.open"
                v-model="filterStore.filters.minVotes"
                :options="voteOptions"
                placeholder="بدون محدودیت"
                search-placeholder="جستجوی تعداد رأی..."
                aria-label="حداقل تعداد رأی"
              />
            </div>

            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="cal-filter-popularity">حداقل محبوبیت</label>
              <SearchableDropdown
                id="cal-filter-popularity" :active="props.open"
                v-model="filterStore.filters.minPopularity"
                :options="popularityOptions"
                placeholder="بدون محدودیت"
                search-placeholder="جستجوی محبوبیت..."
                aria-label="حداقل محبوبیت"
              />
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
                <SearchableDropdown
                  id="cal-filter-imdb" :active="props.open"
                  v-model="filterStore.filters.minImdbRating"
                  :options="imdbOptions"
                  placeholder="بدون محدودیت"
                  search-placeholder="جستجوی امتیاز IMDb..."
                  aria-label="حداقل امتیاز IMDb"
                />
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div class="space-y-1">
                  <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-rt">
                    حداقل Rotten Tomatoes
                  </label>
                  <SearchableDropdown
                    id="cal-filter-rt" :active="props.open"
                    v-model="filterStore.filters.minRtScore"
                    :options="criticOptions"
                    placeholder="بدون محدودیت"
                    search-placeholder="جستجوی درصد..."
                    aria-label="حداقل امتیاز Rotten Tomatoes"
                  />
                </div>

                <div class="space-y-1">
                  <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-metascore">
                    حداقل Metacritic
                  </label>
                  <SearchableDropdown
                    id="cal-filter-metascore" :active="props.open"
                    v-model="filterStore.filters.minMetascore"
                    :options="criticOptions"
                    placeholder="بدون محدودیت"
                    search-placeholder="جستجوی درصد..."
                    aria-label="حداقل امتیاز Metacritic"
                  />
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
                <SearchableDropdown
                  id="cal-filter-trailer-views" :active="props.open"
                  v-model="filterStore.filters.minTrailerViews"
                  :options="viewOptions"
                  placeholder="بدون محدودیت"
                  search-placeholder="جستجوی بازدید..."
                  aria-label="حداقل بازدید تریلر"
                />
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-likes">حداقل لایک</label>
                <SearchableDropdown
                  id="cal-filter-trailer-likes" :active="props.open"
                  v-model="filterStore.filters.minTrailerLikes"
                  :options="likeOptions"
                  placeholder="بدون محدودیت"
                  search-placeholder="جستجوی تعداد لایک..."
                  aria-label="حداقل لایک تریلر"
                />
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-dislikes">حداکثر دیسلایک</label>
                <SearchableDropdown
                  id="cal-filter-trailer-dislikes" :active="props.open"
                  v-model="filterStore.filters.maxTrailerDislikes"
                  :options="dislikeOptions"
                  placeholder="بدون محدودیت"
                  search-placeholder="جستجوی تعداد دیسلایک..."
                  aria-label="حداکثر دیسلایک تریلر"
                />
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="cal-filter-trailer-rating">حداقل امتیاز تریلر</label>
                <SearchableDropdown
                  id="cal-filter-trailer-rating" :active="props.open"
                  v-model="filterStore.filters.minTrailerRating"
                  :options="trailerRatingOptions"
                  placeholder="بدون محدودیت"
                  search-placeholder="جستجوی امتیاز..."
                  aria-label="حداقل امتیاز تریلر"
                />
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
