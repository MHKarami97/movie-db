<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useInfiniteScroll } from '../composables/useInfiniteScroll.js';
import { usePageMeta, truncateDescription } from '../services/SeoMeta.js';
import { DataRepository } from '../services/DataRepository.js';
import { WorkerClient } from '../services/WorkerClient.js';
import { PersianUtils } from '../services/PersianUtils.js';
import {
  CREDIT_SORT_OPTIONS,
  CreditFilters,
  PERSON_ROLE_LABELS,
  RATING_FILTER_OPTIONS,
  createDefaultCreditFilters,
  describeCreditRoles,
  filterAndSortCredits,
  getDepartmentLabel
} from '../services/PeopleFilters.js';
import { PersonCredit, PersonDetail } from '../types/index.js';
import PosterImage from '../components/common/PosterImage.vue';
import SvgIcon from '../components/common/SvgIcon.vue';
import EmptyState from '../components/common/EmptyState.vue';
import SearchableDropdown from '../components/common/SearchableDropdown.vue';

const PAGE_SIZE = 10;

const route = useRoute();
const repo = new DataRepository();
const workerClient = new WorkerClient();

const personId = computed(() => {
  const raw = route.params.id;
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(value) && value > 0 ? value : 0;
});

const loading = ref(true);
const error = ref('');
const notFound = ref(false);
const isLive = ref(false);
const person = ref<PersonDetail | null>(null);
const genres = ref<{ id: number; name: string }[]>([]);

const filters = ref<CreditFilters>(createDefaultCreditFilters());

const filteredCredits = computed(() =>
  person.value ? filterAndSortCredits(person.value.credits, filters.value) : []
);
const { visibleCount, reset: resetVisibleCount } = useInfiniteScroll(
  () => filteredCredits.value.length,
  PAGE_SIZE
);
const visibleCredits = computed(() => filteredCredits.value.slice(0, visibleCount.value));

const profileUrl = computed(() => workerClient.getImageUrl('w300', person.value?.profilePath ?? null));
const roleLabels = computed(() =>
  person.value ? person.value.roles.map((role) => PERSON_ROLE_LABELS[role]) : []
);
const genderLabel = computed(() => {
  const gender = person.value?.gender;
  if (gender === 1) return 'زن';
  if (gender === 2) return 'مرد';
  return '';
});

const biographyIsEnglish = computed(() =>
  PersianUtils.isLikelyEnglish(person.value?.biography ?? '')
);

const metaRows = computed(() => {
  const p = person.value;
  if (!p) return [] as { label: string; value: string }[];
  const rows: { label: string; value: string }[] = [];
  if (p.birthday) rows.push({ label: 'تاریخ تولد', value: PersianUtils.toPersianDigits(p.birthday) });
  if (p.deathday) rows.push({ label: 'تاریخ درگذشت', value: PersianUtils.toPersianDigits(p.deathday) });
  if (genderLabel.value) rows.push({ label: 'جنسیت', value: genderLabel.value });
  if (p.placeOfBirth) rows.push({ label: 'محل تولد', value: p.placeOfBirth });
  const department = getDepartmentLabel(p.knownForDepartment);
  if (department) rows.push({ label: 'زمینه فعالیت', value: department });
  if (p.popularity > 0) rows.push({ label: 'محبوبیت', value: PersianUtils.toPersianDigits(Math.round(p.popularity)) });
  return rows;
});

const externalLinks = computed(() => {
  const p = person.value;
  const links: { label: string; url: string }[] = [];
  if (!p) return links;
  if (p.homepage) links.push({ label: 'وب‌سایت', url: p.homepage });
  if (p.externalIds?.imdbId) {
    links.push({ label: 'IMDb', url: `https://www.imdb.com/name/${p.externalIds.imdbId}/` });
  }
  if (p.externalIds?.instagramId) {
    links.push({ label: 'اینستاگرام', url: `https://www.instagram.com/${p.externalIds.instagramId}/` });
  }
  if (p.externalIds?.twitterId) {
    links.push({ label: 'توییتر', url: `https://twitter.com/${p.externalIds.twitterId}` });
  }
  if (p.externalIds?.facebookId) {
    links.push({ label: 'فیسبوک', url: `https://www.facebook.com/${p.externalIds.facebookId}` });
  }
  if (p.externalIds?.wikidataId) {
    links.push({ label: 'ویکی‌داده', url: `https://www.wikidata.org/wiki/${p.externalIds.wikidataId}` });
  }
  return links;
});

const stats = computed(() => {
  const credits = person.value?.credits ?? [];
  const movieCount = credits.filter((c) => c.type === 'movie').length;
  const tvCount = credits.length - movieCount;
  const rated = credits.filter((c) => c.rating > 0);
  const avg =
    rated.length > 0
      ? Math.round((rated.reduce((sum, c) => sum + c.rating, 0) / rated.length) * 10) / 10
      : 0;
  const years = credits.map((c) => c.year).filter((y) => y > 0);
  return {
    total: credits.length,
    movieCount,
    tvCount,
    avg,
    yearFrom: years.length > 0 ? Math.min(...years) : 0,
    yearTo: years.length > 0 ? Math.max(...years) : 0
  };
});

const genreOptions = computed(() => [
  { value: null as number | null, label: 'همه ژانرها', isDefault: true },
  ...genres.value.map((genre) => ({ value: genre.id as number | null, label: genre.name }))
]);

const ratingOptions = RATING_FILTER_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
  isDefault: option.value === 0
}));

const typeOptions: { value: CreditFilters['type']; label: string }[] = [
  { value: 'all', label: 'همه' },
  { value: 'movie', label: 'فیلم' },
  { value: 'tv', label: 'سریال' }
];

function getPoster(path: string | null): string {
  return workerClient.getImageUrl('w185', path);
}

function creditTypeLabel(type: string): string {
  return type === 'movie' ? 'فیلم' : 'سریال';
}

function creditJobsLabel(credit: PersonCredit): string {
  return describeCreditRoles(credit);
}

function resetCreditFilters(): void {
  filters.value = createDefaultCreditFilters();
}

watch(
  filters,
  () => {
    resetVisibleCount();
  },
  { deep: true }
);

usePageMeta(() => {
  const p = person.value;
  if (!p) return null;
  const roles = p.roles.map((role) => PERSON_ROLE_LABELS[role]).join('، ');
  const description = p.biography
    ? truncateDescription(p.biography)
    : `بیوگرافی و فیلم‌شناسی ${p.name}${roles ? ` (${roles})` : ''}؛ ${PersianUtils.toPersianDigits(p.credits.length)} اثر در فیلم‌ها و سریال‌ها.`;
  return {
    title: `${p.name}${roles ? ` (${roles})` : ''} | بازیگران و عوامل`,
    description,
    canonicalPath: `/person/${p.id}/`,
    robots: 'index'
  };
});

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  notFound.value = false;
  isLive.value = false;
  person.value = null;

  if (personId.value <= 0) {
    notFound.value = true;
    loading.value = false;
    return;
  }

  try {
    const offline = await repo.getPersonDetail(personId.value);
    if (offline) {
      person.value = offline;
    } else {
      const live = await workerClient.getPersonDetail(personId.value);
      if (live) {
        person.value = live;
        isLive.value = true;
      } else {
        notFound.value = true;
      }
    }
  } catch {
    error.value = 'دریافت اطلاعات این شخص ناموفق بود. اتصال اینترنت یا سرویس ورکر را بررسی کنید.';
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  void repo.getPersonGenres().then((list) => {
    genres.value = list ?? [];
  });
  await load();
});
</script>

<template>
  <div class="space-y-6">
    <router-link
      to="/actors/"
      class="inline-flex items-center gap-2 text-xs font-bold text-slate-400 transition hover:text-amber-400"
    >
      <SvgIcon name="chevron-right" size="14" />
      <span>بازگشت به فهرست بازیگران و عوامل</span>
    </router-link>

    <div v-if="loading" class="space-y-6" aria-busy="true">
      <div class="flex flex-col gap-5 rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:flex-row">
        <div class="h-40 w-40 shrink-0 animate-pulse rounded-2xl bg-slate-800"></div>
        <div class="flex-1 space-y-3">
          <div class="h-5 w-1/2 animate-pulse rounded bg-slate-800"></div>
          <div class="h-3 w-1/3 animate-pulse rounded bg-slate-800"></div>
          <div class="h-20 animate-pulse rounded bg-slate-800/60"></div>
        </div>
      </div>
    </div>

    <EmptyState
      v-else-if="error"
      icon="user"
      title="خطا در دریافت اطلاعات"
      :description="error"
      action-text="تلاش دوباره"
      @action="load"
    />

    <EmptyState
      v-else-if="notFound || !person"
      icon="user"
      title="اطلاعاتی برای این شخص پیدا نشد"
      description="این شخص نه در داده آفلاین است و نه در سرویس آنلاین TMDB پیدا شد."
    />

    <template v-else>
      <!-- Header -->
      <div class="flex flex-col gap-5 rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:flex-row">
        <div class="h-40 w-40 shrink-0 self-center overflow-hidden rounded-2xl border border-slate-700 bg-slate-800 sm:self-start">
          <PosterImage
            :src="profileUrl"
            :alt="person.name"
            placeholder-icon="user"
            :icon-size="52"
            sizes="160px"
          />
        </div>

        <div class="min-w-0 flex-1 space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-xl font-bold text-slate-100">{{ person.name }}</h1>
            <span
              v-if="isLive"
              class="rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-bold text-sky-300"
            >
              اطلاعات آنلاین
            </span>
          </div>

          <p v-if="person.originalName && person.originalName !== person.name" class="text-xs text-slate-400" dir="ltr">
            {{ person.originalName }}
          </p>

          <div v-if="roleLabels.length > 0" class="flex flex-wrap gap-1.5">
            <span
              v-for="label in roleLabels"
              :key="label"
              class="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-300"
            >
              {{ label }}
            </span>
          </div>

          <dl v-if="metaRows.length > 0" class="grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            <div v-for="row in metaRows" :key="row.label" class="flex items-center gap-1.5">
              <dt class="text-slate-500">{{ row.label }}:</dt>
              <dd class="font-medium text-slate-200">{{ row.value }}</dd>
            </div>
          </dl>

          <div v-if="externalLinks.length > 0" class="flex flex-wrap gap-2 pt-1">
            <a
              v-for="link in externalLinks"
              :key="link.label"
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-bold text-slate-300 transition hover:border-amber-400/40 hover:text-amber-300"
            >
              <SvgIcon name="external-link" size="12" />
              <span>{{ link.label }}</span>
            </a>
          </div>
        </div>
      </div>

      <!-- Biography -->
      <div v-if="person.biography" class="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5">
        <h2 class="mb-2 text-sm font-bold text-slate-100">بیوگرافی</h2>
        <p
          class="whitespace-pre-line text-xs leading-6 text-slate-300"
          :dir="biographyIsEnglish ? 'ltr' : 'rtl'"
          :class="biographyIsEnglish ? 'text-left' : 'text-right'"
        >{{ person.biography }}</p>
      </div>

      <!-- Stats -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[11px] text-slate-500">کل آثار</span>
          <span class="text-base font-bold text-slate-100">{{ PersianUtils.toPersianDigits(stats.total) }}</span>
        </div>
        <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[11px] text-slate-500">فیلم / سریال</span>
          <span class="text-base font-bold text-slate-100">
            {{ PersianUtils.toPersianDigits(stats.movieCount) }} / {{ PersianUtils.toPersianDigits(stats.tvCount) }}
          </span>
        </div>
        <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[11px] text-slate-500">میانگین امتیاز</span>
          <span class="inline-flex items-center justify-center gap-1 text-base font-bold text-amber-400">
            <SvgIcon v-if="stats.avg > 0" name="star" size="13" className="fill-amber-400 text-amber-400" />
            <span>{{ stats.avg > 0 ? PersianUtils.toPersianDigits(stats.avg.toFixed(1)) : '—' }}</span>
          </span>
        </div>
        <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
          <span class="block text-[11px] text-slate-500">بازه سال‌ها</span>
          <span class="text-base font-bold text-slate-100">
            <template v-if="stats.yearFrom > 0">
              {{ PersianUtils.toPersianDigits(stats.yearFrom) }} - {{ PersianUtils.toPersianDigits(stats.yearTo) }}
            </template>
            <template v-else>—</template>
          </span>
        </div>
      </div>

      <!-- Filmography -->
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-sm font-bold text-slate-200">
            فیلم‌شناسی
            <span class="text-xs font-normal text-slate-400">
              ({{ PersianUtils.toPersianDigits(filteredCredits.length) }} اثر)
            </span>
          </h2>

          <div class="flex flex-wrap items-center gap-2.5">
            <SearchableDropdown
              v-model="filters.sort"
              :options="CREDIT_SORT_OPTIONS"
              :full-width="false"
              compact
              search-placeholder="جستجوی ترتیب..."
              aria-label="مرتب‌سازی فیلم‌شناسی"
            />
            <button
              v-if="filters.type !== 'all' || filters.genreId !== null || filters.minRating > 0 || filters.query.trim()"
              type="button"
              class="text-xs font-bold text-amber-400 transition hover:underline"
              @click="resetCreditFilters"
            >
              پاک کردن فیلترها
            </button>
          </div>
        </div>

        <div class="flex flex-col gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/40 p-3 sm:flex-row sm:items-center">
          <div class="relative flex-1">
            <span class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">
              <SvgIcon name="search" size="16" />
            </span>
            <input
              v-model="filters.query"
              type="text"
              placeholder="جستجوی عنوان یا نقش..."
              class="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pl-9 pr-9 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              aria-label="جستجو در فیلم‌شناسی"
            />
            <button
              v-if="filters.query"
              type="button"
              class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-slate-300"
              aria-label="پاک کردن جستجو"
              @click="filters.query = ''"
            >
              <SvgIcon name="close" size="14" />
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <button
              v-for="option in typeOptions"
              :key="option.value"
              type="button"
              :aria-pressed="filters.type === option.value"
              :class="[
                'rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition',
                filters.type === option.value
                  ? 'border-amber-400 bg-amber-400/15 font-bold text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              ]"
              @click="filters.type = option.value"
            >
              {{ option.label }}
            </button>

            <SearchableDropdown
              v-model="filters.genreId"
              :options="genreOptions"
              :full-width="false"
              compact
              placeholder="ژانر"
              search-placeholder="جستجوی ژانر..."
              aria-label="فیلتر ژانر"
            />

            <SearchableDropdown
              v-model="filters.minRating"
              :options="ratingOptions"
              :full-width="false"
              compact
              placeholder="امتیاز"
              search-placeholder="جستجوی امتیاز..."
              aria-label="فیلتر امتیاز"
            />
          </div>
        </div>

        <div
          v-if="visibleCredits.length > 0"
          class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
        >
          <router-link
            v-for="credit in visibleCredits"
            :key="credit.type + '-' + credit.id"
            :to="`/title/${credit.type}/${credit.id}/`"
            class="group flex flex-col justify-between space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/40 p-3 transition hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <div class="relative aspect-[2/3] w-full overflow-hidden rounded-xl">
              <PosterImage
                :src="getPoster(credit.posterPath)"
                :alt="credit.title"
                sizes="(max-width: 640px) 45vw, (max-width: 768px) 30vw, (max-width: 1024px) 22vw, 18vw"
                img-class="group-hover:scale-105 transition duration-300"
              />
            </div>

            <div class="space-y-1">
              <div class="flex items-center justify-between text-[10px]">
                <span class="font-bold text-slate-300">{{ creditTypeLabel(credit.type) }}</span>
                <span class="font-bold text-amber-400">
                  {{ credit.year > 0 ? PersianUtils.toPersianDigits(credit.year) : '—' }}
                </span>
              </div>

              <h4 class="truncate text-right text-xs font-bold text-slate-100 transition group-hover:text-amber-400" dir="ltr">
                {{ credit.title || credit.originalTitle }}
              </h4>

              <p v-if="creditJobsLabel(credit)" class="truncate text-[10px] text-slate-400">
                {{ creditJobsLabel(credit) }}
              </p>

              <div v-if="credit.rating > 0" class="flex items-center gap-1 text-[10px] font-bold text-amber-400">
                <SvgIcon name="star" size="11" className="fill-amber-400 text-amber-400" />
                <span>{{ PersianUtils.toPersianDigits(credit.rating.toFixed(1)) }}</span>
              </div>
            </div>
          </router-link>
        </div>

        <EmptyState
          v-else
          icon="search"
          title="اثری با این فیلترها پیدا نشد"
          description="عبارت جستجو یا فیلترهای فیلم‌شناسی را تغییر دهید."
          action-text="پاک کردن فیلترها"
          @action="resetCreditFilters"
        />
      </div>
    </template>
  </div>
</template>
