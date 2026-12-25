<script setup lang="ts">
import { computed, ref } from 'vue';
import { useFilterStore } from '../../stores/filterStore.js';
import { PersianUtils } from '../../services/PersianUtils.js';
import SvgIcon from '../common/SvgIcon.vue';
import SearchableDropdown from '../common/SearchableDropdown.vue';

defineProps<{
  open: boolean;
}>();

defineEmits<{
  (e: 'close'): void;
}>();

const filterStore = useFilterStore();

type DropdownOption = {
  value: string | number | null;
  label: string;
  hint?: string;
  keywords?: string;
  isDefault?: boolean;
};

const voteSteps = [0, 10, 50, 100, 500, 1000];
const popularitySteps = [0, 5, 10, 25, 50, 100, 250];
const imdbSteps = [0, 5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
const criticScoreSteps = [0, 50, 60, 70, 75, 80, 85, 90];

const releaseTypes = [
  { key: 'theatrical', label: 'اکران سینما' },
  { key: 'digital', label: 'انتشار دیجیتال' },
  { key: 'physical', label: 'دیسک / فیزیکی' },
  { key: 'premiere', label: 'افتتاحیه' },
  { key: 'tv', label: 'پخش تلویزیونی' }
];

const activeTab = ref<'general' | 'trailer'>('general');

function imdbLabel(value: number): string {
  return value === 0 ? 'بدون محدودیت' : `${PersianUtils.toPersianDigits(value)} از ۱۰ یا بیشتر`;
}

function percentLabel(value: number): string {
  return value === 0 ? 'بدون محدودیت' : `${PersianUtils.toPersianDigits(value)}٪ یا بیشتر`;
}

function compactNumber(value: number): string {
  const trim = (n: number): string => n.toFixed(1).replace(/\.0$/, '');
  if (value >= 1_000_000) return `${trim(value / 1_000_000)} میلیون`;
  if (value >= 1000) return `${trim(value / 1000)} هزار`;
  return String(value);
}

function atLeastLabel(value: number): string {
  return value === 0 ? 'بدون محدودیت' : `${PersianUtils.toPersianDigits(compactNumber(value))} یا بیشتر`;
}

/** Build searchable options for the numeric "at least" steps. */
function numberOptions(steps: number[], label: (value: number) => string): DropdownOption[] {
  return steps.map((v) => ({
    value: v,
    label: label(v),
    keywords: v === 0 ? 'همه هر بدون محدودیت' : PersianUtils.toPersianDigits(v)
  }));
}

const imdbOptions: DropdownOption[] = imdbSteps.map((v) => ({
  value: v,
  label: imdbLabel(v),
  keywords: v === 0 ? 'همه هر امتیاز' : `imdb ${v}`
}));

const criticOptions: DropdownOption[] = criticScoreSteps.map((v) => ({
  value: v,
  label: percentLabel(v),
  keywords: v === 0 ? 'همه هر امتیاز' : `${v} درصد`
}));

const voteOptions = numberOptions(voteSteps, atLeastLabel);
const popularityOptions = numberOptions(popularitySteps, atLeastLabel);

const languageOptions = computed<DropdownOption[]>(() => [
  { value: '', label: 'همه زبان‌ها', keywords: 'همه هر', isDefault: true },
  ...filterStore.dictionaries.languages.map((l) => ({
    value: l.code,
    label: l.name,
    hint: l.name !== l.code ? l.code.toUpperCase() : undefined,
    keywords: l.code
  }))
]);

const countryOptions = computed<DropdownOption[]>(() => [
  { value: '', label: 'همه کشورها', keywords: 'همه هر', isDefault: true },
  ...filterStore.dictionaries.countries.map((c) => ({
    value: c.code,
    label: c.name,
    hint: c.code,
    keywords: c.code
  }))
]);

const releaseTypeOptions: DropdownOption[] = [
  { value: '', label: 'همه انواع', keywords: 'همه هر', isDefault: true },
  ...releaseTypes.map((t) => ({ value: t.key, label: t.label }))
];

const providerOptions = computed<DropdownOption[]>(() => [
  { value: null, label: 'همه پلتفرم‌ها', keywords: 'همه هر', isDefault: true },
  ...filterStore.dictionaries.providers.map((p) => ({ value: p.id, label: p.name }))
]);

const chipBase =
  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition';
const chipOff = 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200';
const chipOn =
  'border-amber-400 bg-amber-400/15 text-amber-200 font-bold shadow-[inset_0_0_0_1px_rgba(251,191,36,0.35)]';

function toggleGenre(genreId: number) {
  const idx = filterStore.selectedGenres.indexOf(genreId);
  if (idx >= 0) {
    filterStore.selectedGenres.splice(idx, 1);
  } else {
    filterStore.selectedGenres.push(genreId);
  }
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-sm flex justify-end"
    @click.self="$emit('close')"
  >
    <div
      class="w-full max-w-md h-full bg-slate-900 border-r border-slate-800 flex flex-col justify-between overflow-hidden"
    >
      <div class="flex min-h-0 flex-1 flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-slate-800 p-4">
          <div class="flex min-w-0 items-center gap-2">
            <SvgIcon name="filter" size="18" class-name="text-amber-400" />
            <h3 class="truncate text-base font-bold text-slate-100">فیلترهای پیشرفته</h3>
          </div>
          <button
            type="button"
            @click="$emit('close')"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="بستن"
          >
            <SvgIcon name="close" size="18" />
          </button>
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
                v-if="filterStore.hasTrailer"
                class="rounded-full px-1.5 text-[10px] leading-4"
                :class="activeTab === 'trailer' ? 'bg-slate-950/80 text-amber-300' : 'bg-amber-500 text-slate-950'"
              >
                {{ PersianUtils.toPersianDigits(1) }}
              </span>
            </button>
          </div>
        </div>

        <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 pb-6">
          <!-- ============ General filters ============ -->
          <template v-if="activeTab === 'general'">
            <!-- Cinema vs Online Special Toggle -->
            <div class="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5">
              <label class="flex cursor-pointer items-center justify-between gap-3">
                <span class="text-xs font-bold text-amber-300">در حال اکران سینما (هنوز آنلاین نشده)</span>
                <input
                  type="checkbox"
                  v-model="filterStore.inCinemaNotOnline"
                  class="h-4 w-4 shrink-0 rounded accent-amber-500"
                />
              </label>
              <p class="text-[11px] leading-relaxed text-slate-400">
                عناوینی که اکران سینمایی آن‌ها آغاز شده اما هنوز روی پلتفرم‌های دیجیتال منتشر نشده‌اند.
              </p>
            </div>

            <!-- Media Type -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400">نوع اثر</label>
              <div class="grid grid-cols-3 gap-2">
                <button
                  v-for="opt in [
                    { key: 'all', label: 'همه' },
                    { key: 'movie', label: 'فیلم' },
                    { key: 'tv', label: 'سریال' }
                  ]"
                  :key="opt.key"
                  type="button"
                  :aria-pressed="filterStore.typeFilter === opt.key"
                  @click="filterStore.typeFilter = opt.key as any"
                  class="rounded-xl border py-2 text-xs font-semibold transition"
                  :class="
                    filterStore.typeFilter === opt.key
                      ? 'border-amber-400 bg-amber-400/15 font-bold text-amber-200 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.35)]'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  "
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <!-- Language -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="search-filter-language">زبان</label>
              <SearchableDropdown
                id="search-filter-language" :active="open"
                v-model="filterStore.selectedLanguage"
                :options="languageOptions"
                placeholder="همه زبان‌ها"
                search-placeholder="جستجوی زبان..."
                empty-text="زبانی با این نام پیدا نشد"
                aria-label="زبان"
              />
            </div>

            <!-- Country -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="search-filter-country">کشور سازنده</label>
              <SearchableDropdown
                id="search-filter-country" :active="open"
                v-model="filterStore.selectedCountry"
                :options="countryOptions"
                placeholder="همه کشورها"
                search-placeholder="جستجوی کشور..."
                empty-text="کشوری با این نام پیدا نشد"
                aria-label="کشور سازنده"
              />
            </div>

            <!-- Release Type -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="search-filter-release">نوع انتشار</label>
              <SearchableDropdown
                id="search-filter-release" :active="open"
                v-model="filterStore.selectedReleaseType"
                :options="releaseTypeOptions"
                placeholder="همه انواع"
                search-placeholder="جستجوی نوع انتشار..."
                aria-label="نوع انتشار"
              />
            </div>

            <!-- Minimum Rating Slider -->
            <div class="space-y-2">
              <div class="flex items-center justify-between text-xs font-bold">
                <span class="text-slate-400">حداقل امتیاز TMDB</span>
                <span class="text-amber-400">{{ PersianUtils.toPersianDigits(filterStore.minRating) }} از ۱۰</span>
              </div>
              <input
                type="range"
                min="0"
                max="9"
                step="0.5"
                v-model.number="filterStore.minRating"
                class="w-full cursor-pointer accent-amber-500"
              />
            </div>

            <!-- Minimum Vote Count -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="search-filter-votes">حداقل تعداد رأی</label>
              <SearchableDropdown
                id="search-filter-votes" :active="open"
                v-model="filterStore.minVotes"
                :options="voteOptions"
                placeholder="بدون محدودیت"
                search-placeholder="جستجوی تعداد رأی..."
                aria-label="حداقل تعداد رأی"
              />
            </div>

            <!-- Minimum Popularity -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="search-filter-popularity">حداقل محبوبیت</label>
              <SearchableDropdown
                id="search-filter-popularity" :active="open"
                v-model="filterStore.minPopularity"
                :options="popularityOptions"
                placeholder="بدون محدودیت"
                search-placeholder="جستجوی محبوبیت..."
                aria-label="حداقل محبوبیت"
              />
            </div>

            <!-- External scores (OMDb) -->
            <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
              <div class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                  <SvgIcon name="star" size="13" class-name="text-amber-400" />
                  <span>امتیازهای جهانی</span>
                </span>
                <span class="text-[10px] text-slate-500">اختیاری</span>
              </div>

              <div class="space-y-1">
                <label class="block text-[11px] font-semibold text-slate-400" for="search-filter-imdb">
                  حداقل امتیاز IMDb
                </label>
                <SearchableDropdown
                  id="search-filter-imdb" :active="open"
                  v-model="filterStore.minImdbRating"
                  :options="imdbOptions"
                  placeholder="همه امتیازها"
                  search-placeholder="جستجوی امتیاز..."
                  aria-label="حداقل امتیاز IMDb"
                />
              </div>

              <div class="grid grid-cols-2 gap-2">
                <div class="space-y-1">
                  <label class="block text-[11px] font-semibold text-slate-400" for="search-filter-rt">
                    Rotten Tomatoes
                  </label>
                  <SearchableDropdown
                    id="search-filter-rt" :active="open"
                    v-model="filterStore.minRtScore"
                    :options="criticOptions"
                    placeholder="همه درصدها"
                    search-placeholder="جستجوی درصد..."
                    aria-label="حداقل امتیاز Rotten Tomatoes"
                  />
                </div>
                <div class="space-y-1">
                  <label class="block text-[11px] font-semibold text-slate-400" for="search-filter-metascore">
                    Metacritic
                  </label>
                  <SearchableDropdown
                    id="search-filter-metascore" :active="open"
                    v-model="filterStore.minMetascore"
                    :options="criticOptions"
                    placeholder="همه درصدها"
                    search-placeholder="جستجوی درصد..."
                    aria-label="حداقل امتیاز Metacritic"
                  />
                </div>
              </div>

              <p class="text-[10px] leading-relaxed text-slate-500">
                عنوان‌های بدون داده OMDb هنگام فعال بودن این فیلترها نمایش داده نمی‌شوند.
              </p>
            </div>

            <!-- Streaming Providers Select -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-slate-400" for="search-filter-provider">پلتفرم استریم</label>
              <SearchableDropdown
                id="search-filter-provider" :active="open"
                v-model="filterStore.selectedProvider"
                :options="providerOptions"
                placeholder="همه پلتفرم‌ها"
                search-placeholder="جستجوی پلتفرم..."
                empty-text="پلتفرمی با این نام پیدا نشد"
                aria-label="پلتفرم استریم"
              />
            </div>

            <!-- Genres are intentionally the last block: the list is long. -->
            <div class="space-y-2 border-t border-slate-800 pt-4">
              <div class="flex items-center justify-between gap-2">
                <label class="block text-xs font-bold text-slate-400">ژانر</label>
                <span class="text-[10px] text-slate-500">هرکدام از موارد انتخابی</span>
              </div>
              <div class="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto p-0.5">
                <button
                  v-for="genre in filterStore.dictionaries.genres"
                  :key="genre.id"
                  type="button"
                  :aria-pressed="filterStore.selectedGenres.includes(genre.id)"
                  @click="toggleGenre(genre.id)"
                  :class="[chipBase, filterStore.selectedGenres.includes(genre.id) ? chipOn : chipOff]"
                >
                  <SvgIcon
                    v-if="filterStore.selectedGenres.includes(genre.id)"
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
                این بخش از فیلترهای عمومی جداست و فقط بر اساس تریلر رسمی یوتیوب عمل می‌کند.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="filterStore.hasTrailer"
              @click="filterStore.hasTrailer = !filterStore.hasTrailer"
              class="flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-right transition"
              :class="
                filterStore.hasTrailer
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
              "
            >
              <span class="flex min-w-0 items-center gap-2.5">
                <span
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition"
                  :class="filterStore.hasTrailer ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-400'"
                >
                  <SvgIcon name="play" size="15" />
                </span>
                <span class="min-w-0">
                  <span
                    class="block text-xs font-bold"
                    :class="filterStore.hasTrailer ? 'text-amber-200' : 'text-slate-200'"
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
                :class="filterStore.hasTrailer ? 'bg-amber-500' : 'bg-slate-700'"
                aria-hidden="true"
              >
                <span
                  class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all"
                  :class="filterStore.hasTrailer ? 'right-[22px]' : 'right-0.5'"
                ></span>
              </span>
            </button>
          </template>
        </div>
      </div>

      <!-- Footer Buttons -->
      <div class="flex gap-3 border-t border-slate-800 p-4">
        <button
          type="button"
          @click="filterStore.resetFilters()"
          class="flex-1 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
        >
          پاک کردن فیلترها
        </button>
        <button
          type="button"
          @click="$emit('close')"
          class="flex-1 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-600"
        >
          اعمال و مشاهده ({{ PersianUtils.toPersianDigits(filterStore.filteredTitles.length) }})
        </button>
      </div>
    </div>
  </div>
</template>
