<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { DataRepository } from '../../services/DataRepository.js';
import { WorkerClient } from '../../services/WorkerClient.js';
import { PersianUtils } from '../../services/PersianUtils.js';
import {
  PEOPLE_SORT_OPTIONS,
  PeopleFilters,
  PeopleSortKey,
  countActivePeopleFilters,
  createDefaultPeopleFilters,
  filterAndSortPeople,
  normalizeSearchText
} from '../../services/PeopleFilters.js';
import { PersonIndexEntry, PersonSearchResult } from '../../types/index.js';
import PersonCard from './PersonCard.vue';
import PeopleFilterDrawer from './PeopleFilterDrawer.vue';
import EmptyState from '../common/EmptyState.vue';
import SearchableDropdown from '../common/SearchableDropdown.vue';
import SvgIcon from '../common/SvgIcon.vue';

const props = withDefaults(
  defineProps<{
    showAllActorsLink?: boolean;
  }>(),
  { showAllActorsLink: false }
);

const PAGE_SIZE = 10;

const repo = new DataRepository();
const workerClient = new WorkerClient();

const loading = ref(true);
const people = ref<PersonIndexEntry[]>([]);
const genres = ref<{ id: number; name: string }[]>([]);
const usingLiveList = ref(false);
const livePeople = ref<PersonSearchResult[]>([]);
const livePage = ref(1);
const liveTotalPages = ref(0);
const liveLoadingMore = ref(false);
const liveListError = ref('');
const liveLoadMoreError = ref('');

const filters = ref<PeopleFilters>(createDefaultPeopleFilters());
const visibleCount = ref(PAGE_SIZE);
const showFilterDrawer = ref(false);

const onlineSearchResults = ref<PersonSearchResult[]>([]);
const isSearchingOnline = ref(false);
const hasSearchedOnline = ref(false);
const onlineSearchError = ref('');

const activeFilterCount = computed(() => countActivePeopleFilters(filters.value));

const filteredPeople = computed(() =>
  filterAndSortPeople(people.value, filters.value)
);
const visiblePeople = computed(() => filteredPeople.value.slice(0, visibleCount.value));

const filteredLivePeople = computed(() => {
  const query = normalizeSearchText(filters.value.query);
  if (!query) return livePeople.value;
  return livePeople.value.filter((person) => normalizeSearchText(person.name).includes(query));
});
const visibleLivePeople = computed(() =>
  filteredLivePeople.value.slice(0, visibleCount.value)
);
const hasMoreLive = computed(
  () => visibleCount.value < filteredLivePeople.value.length || livePage.value < liveTotalPages.value
);

const sortModel = computed<string | number | null>({
  get: () => filters.value.sort,
  set: (value) => {
    filters.value = {
      ...filters.value,
      sort: (typeof value === 'string' ? (value as PeopleSortKey) : 'popularity')
    };
  }
});

async function loadInitial(): Promise<void> {
  loading.value = true;
  liveListError.value = '';
  liveLoadMoreError.value = '';
  try {
    const [index, genreList] = await Promise.all([
      repo.getPeopleIndex(),
      repo.getPersonGenres()
    ]);
    genres.value = genreList ?? [];

    if (index && index.people.length > 0) {
      usingLiveList.value = false;
      people.value = index.people;
      return;
    }

    usingLiveList.value = true;
    try {
      const popular = await workerClient.getPopularPeople(1);
      livePeople.value = Array.isArray(popular.results) ? popular.results : [];
      livePage.value = popular.page || 1;
      liveTotalPages.value = popular.totalPages || 0;
    } catch {
      liveListError.value =
        'داده آفلاین بازیگران هنوز منتشر نشده و دریافت فهرست آنلاین هم ناموفق بود. اتصال اینترنت یا سرویس ورکر را بررسی کنید.';
    }
  } finally {
    loading.value = false;
  }
}

async function loadMoreLive(): Promise<void> {
  if (liveLoadingMore.value || livePage.value >= liveTotalPages.value) return;
  liveLoadingMore.value = true;
  liveLoadMoreError.value = '';
  const nextPage = livePage.value + 1;
  try {
    const res = await workerClient.getPopularPeople(nextPage);
    const existing = new Set(livePeople.value.map((person) => person.id));
    const fresh = (Array.isArray(res.results) ? res.results : []).filter(
      (person) => !existing.has(person.id)
    );
    livePeople.value = [...livePeople.value, ...fresh];
    livePage.value = res.page || nextPage;
    liveTotalPages.value = res.totalPages || liveTotalPages.value;
  } catch {
    liveLoadMoreError.value = 'دریافت صفحه بعدی فهرست محبوب ناموفق بود.';
  } finally {
    liveLoadingMore.value = false;
  }
}

async function handleLiveLoadMore(): Promise<void> {
  if (visibleCount.value < filteredLivePeople.value.length) {
    visibleCount.value += PAGE_SIZE;
    return;
  }
  if (livePage.value < liveTotalPages.value) {
    await loadMoreLive();
    if (!liveLoadMoreError.value) visibleCount.value += PAGE_SIZE;
  }
}

function loadMore(): void {
  visibleCount.value += PAGE_SIZE;
}

function resetAll(): void {
  filters.value = createDefaultPeopleFilters();
  onlineSearchResults.value = [];
  hasSearchedOnline.value = false;
  onlineSearchError.value = '';
  visibleCount.value = PAGE_SIZE;
}

async function runOnlineSearch(): Promise<void> {
  const query = filters.value.query.trim();
  if (!query || isSearchingOnline.value) return;
  isSearchingOnline.value = true;
  onlineSearchError.value = '';
  hasSearchedOnline.value = true;
  try {
    const res = await workerClient.searchPeopleLive(query);
    if (filters.value.query.trim() !== query) return;
    onlineSearchResults.value = Array.isArray(res?.results) ? res.results : [];
  } catch {
    if (filters.value.query.trim() !== query) return;
    onlineSearchResults.value = [];
    onlineSearchError.value =
      'جستجوی آنلاین بازیگران ناموفق بود. اتصال اینترنت یا سرویس ورکر را بررسی کنید.';
  } finally {
    isSearchingOnline.value = false;
  }
}

watch(
  filters,
  () => {
    visibleCount.value = PAGE_SIZE;
  },
  { deep: true }
);

watch(
  () => filters.value.query,
  () => {
    onlineSearchResults.value = [];
    hasSearchedOnline.value = false;
    onlineSearchError.value = '';
  }
);

let autoSearchTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  [() => filters.value.query, () => filteredPeople.value.length, () => usingLiveList.value],
  ([query, count, liveMode]) => {
    if (autoSearchTimer) {
      clearTimeout(autoSearchTimer);
      autoSearchTimer = null;
    }
    const trimmed = query.trim();
    if (
      trimmed.length < 2 ||
      liveMode ||
      count > 0 ||
      hasSearchedOnline.value ||
      isSearchingOnline.value
    ) {
      return;
    }
    autoSearchTimer = setTimeout(() => {
      autoSearchTimer = null;
      void runOnlineSearch();
    }, 500);
  }
);

onMounted(() => {
  void loadInitial();
});

onBeforeUnmount(() => {
  if (autoSearchTimer) clearTimeout(autoSearchTimer);
});
</script>

<template>
  <div class="space-y-5">
    <div
      v-if="props.showAllActorsLink"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/40 px-4 py-3"
    >
      <p class="text-xs leading-6 text-slate-400">
        بین بازیگران و عوامل جستجو کنید یا فهرست کامل آن‌ها را با فیلترهای بیشتر ببینید.
      </p>
      <router-link
        to="/actors/"
        class="inline-flex shrink-0 items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
      >
        <SvgIcon name="user" size="14" />
        <span>همه بازیگران و عوامل</span>
      </router-link>
    </div>

    <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div class="relative flex-1">
        <span class="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500">
          <SvgIcon name="search" size="18" />
        </span>
        <input
          v-model="filters.query"
          type="text"
          placeholder="جستجوی نام بازیگر یا عضو عوامل..."
          class="w-full rounded-2xl border border-slate-800 bg-slate-900 py-3.5 pl-10 pr-11 text-sm text-slate-100 placeholder-slate-500 shadow-lg focus:border-amber-500 focus:outline-none"
          aria-label="جستجوی بازیگران و عوامل"
        />
        <button
          v-if="filters.query"
          type="button"
          class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-slate-300"
          aria-label="پاک کردن جستجو"
          @click="filters.query = ''"
        >
          <SvgIcon name="close" size="16" />
        </button>
      </div>

      <button
        v-if="!usingLiveList"
        type="button"
        class="flex shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3.5 text-xs font-bold text-slate-200 shadow-lg transition hover:bg-slate-800"
        @click="showFilterDrawer = true"
      >
        <SvgIcon name="filter" size="18" className="text-amber-400" />
        <span>فیلترها</span>
        <span
          v-if="activeFilterCount > 0"
          class="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-slate-950"
        >
          {{ PersianUtils.toPersianDigits(activeFilterCount) }}
        </span>
      </button>
    </div>

    <div
      v-if="usingLiveList && !loading"
      class="flex items-start gap-2.5 rounded-2xl border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-xs leading-6 text-sky-200"
    >
      <SvgIcon name="info" size="16" className="mt-0.5 shrink-0 text-sky-300" />
      <p>
        داده آفلاین بازیگران در دسترس نیست؛ فهرست محبوب بازیگران از سرویس آنلاین نمایش داده می‌شود.
      </p>
    </div>

    <div v-if="loading" class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
      <div
        v-for="n in 6"
        :key="n"
        class="animate-pulse space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-4"
      >
        <div class="flex items-center gap-3.5">
          <div class="h-[72px] w-[72px] rounded-full bg-slate-800"></div>
          <div class="flex-1 space-y-2">
            <div class="h-3.5 w-2/3 rounded bg-slate-800"></div>
            <div class="h-3 w-1/3 rounded bg-slate-800"></div>
          </div>
        </div>
        <div class="h-12 rounded-lg bg-slate-800/60"></div>
      </div>
    </div>

    <template v-else-if="liveListError">
      <EmptyState
        icon="user"
        title="فهرست بازیگران در دسترس نیست"
        :description="liveListError"
        action-text="تلاش دوباره"
        @action="loadInitial"
      />
    </template>

    <template v-else-if="usingLiveList">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-bold text-slate-200">
          بازیگران محبوب
          <span class="text-xs font-normal text-slate-400">
            ({{ PersianUtils.toPersianDigits(filteredLivePeople.length) }} نفر)
          </span>
        </h3>
        <span class="rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-[10px] font-bold text-sky-300">
          آنلاین
        </span>
      </div>

      <div v-if="visibleLivePeople.length > 0" class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <PersonCard v-for="person in visibleLivePeople" :key="person.id" :person="person" />
      </div>

      <EmptyState
        v-else
        icon="search"
        title="بازیگری در فهرست محبوب پیدا نشد"
        description="عبارت جستجو را تغییر دهید یا از بخش جستجوی آنلاین پایین همین صفحه استفاده کنید."
      />

      <div v-if="hasMoreLive" class="flex flex-col items-center gap-2 py-2">
        <button
          type="button"
          :disabled="liveLoadingMore"
          class="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
          @click="handleLiveLoadMore"
        >
          <span
            v-if="liveLoadingMore"
            class="h-4 w-4 animate-spin rounded-full border-2 border-slate-700 border-t-amber-400"
          ></span>
          <span>{{ liveLoadingMore ? 'در حال دریافت...' : 'نمایش ۱۰ مورد بیشتر' }}</span>
        </button>
        <p v-if="liveLoadMoreError" class="text-xs text-rose-300">{{ liveLoadMoreError }}</p>
      </div>
    </template>

    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-sm font-bold text-slate-200">
          بازیگران و عوامل
          <span class="text-xs font-normal text-slate-400">
            ({{ PersianUtils.toPersianDigits(filteredPeople.length) }} نفر)
          </span>
        </h3>

        <div class="flex flex-wrap items-center gap-2.5">
          <SearchableDropdown
            v-model="sortModel"
            :options="PEOPLE_SORT_OPTIONS"
            :full-width="false"
            compact
            search-placeholder="جستجوی ترتیب..."
            aria-label="مرتب‌سازی بازیگران"
          />
          <button
            v-if="activeFilterCount > 0 || filters.query.trim()"
            type="button"
            class="text-xs font-bold text-amber-400 transition hover:underline"
            @click="resetAll"
          >
            پاک کردن فیلترها
          </button>
        </div>
      </div>

      <div
        v-if="visiblePeople.length > 0"
        class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        <PersonCard v-for="person in visiblePeople" :key="person.id" :person="person" />
      </div>

      <EmptyState
        v-else
        icon="search"
        title="بازیگری پیدا نشد"
        description="عبارت جستجو یا فیلترها را تغییر دهید؛ اگر بازیگر در داده آفلاین نباشد، می‌توانید از جستجوی آنلاین پایین صفحه استفاده کنید."
        action-text="پاک کردن جستجو و فیلترها"
        @action="resetAll"
      />

      <div
        v-if="visibleCount < filteredPeople.length"
        class="flex flex-col items-center gap-2 py-2"
      >
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
          @click="loadMore"
        >
          <span>نمایش {{ PersianUtils.toPersianDigits(Math.min(PAGE_SIZE, filteredPeople.length - visibleCount)) }} مورد بیشتر</span>
        </button>
        <p class="text-[11px] text-slate-500">
          نمایش {{ PersianUtils.toPersianDigits(visiblePeople.length) }} از
          {{ PersianUtils.toPersianDigits(filteredPeople.length) }} نفر
        </p>
      </div>
    </template>

    <div
      v-if="filters.query.trim()"
      class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
            <SvgIcon name="globe" size="16" />
          </span>
          <div>
            <h3 class="text-xs font-bold text-slate-100">جستجوی آنلاین در TMDB</h3>
            <p class="mt-0.5 text-[11px] leading-5 text-slate-400">
              اگر بازیگر یا عضو عوامل در داده آفلاین نبود، اینجا جستجو کنید.
            </p>
          </div>
        </div>
        <button
          type="button"
          :disabled="isSearchingOnline"
          class="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
          @click="runOnlineSearch"
        >
          <SvgIcon name="globe" size="14" />
          <span>
            {{ isSearchingOnline ? 'در حال جستجو...' : hasSearchedOnline ? 'جستجوی دوباره' : 'جستجوی آنلاین' }}
          </span>
        </button>
      </div>

      <p v-if="onlineSearchError" class="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs leading-6 text-rose-200">
        {{ onlineSearchError }}
      </p>

      <div v-if="isSearchingOnline" class="flex items-center gap-2 text-xs text-slate-400">
        <span class="h-4 w-4 animate-spin rounded-full border-2 border-slate-700 border-t-amber-400"></span>
        <span>در حال جستجو در سرویس آنلاین...</span>
      </div>

      <template v-else-if="hasSearchedOnline && !onlineSearchError">
        <div
          v-if="onlineSearchResults.length > 0"
          class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          <PersonCard
            v-for="person in onlineSearchResults"
            :key="'online-' + person.id"
            :person="person"
          />
        </div>
        <p v-else class="text-xs text-slate-400">نتیجه‌ای در جستجوی آنلاین پیدا نشد.</p>
      </template>
    </div>

    <PeopleFilterDrawer
      v-model:filters="filters"
      :open="showFilterDrawer"
      :genres="genres"
      @close="showFilterDrawer = false"
    />
  </div>
</template>
