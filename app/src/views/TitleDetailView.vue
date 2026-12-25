<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { MediaType, TitleDetail, TrailerStats } from '../types/index.js';
import { DataRepository } from '../services/DataRepository.js';
import { WorkerClient } from '../services/WorkerClient.js';
import { PersianUtils } from '../services/PersianUtils.js';
import { useCountdown } from '../composables/useCountdown.js';
import { useSettingsStore } from '../stores/settingsStore.js';
import SvgIcon from '../components/common/SvgIcon.vue';
import PosterImage from '../components/common/PosterImage.vue';
import SkeletonCard from '../components/common/SkeletonCard.vue';
import GapBadge from '../components/title/GapBadge.vue';
import ReleaseTimeline from '../components/title/ReleaseTimeline.vue';
import WatchProviders from '../components/title/WatchProviders.vue';
import CastList from '../components/title/CastList.vue';
import CrewList from '../components/title/CrewList.vue';
import SeasonList from '../components/title/SeasonList.vue';
import BaseModal from '../components/common/BaseModal.vue';
import ReviewEditor from '../components/review/ReviewEditor.vue';
import { TitleFacts } from '../services/TitleFacts.js';
import { trailerPagePath } from '../services/TrailerCatalog.js';
import TitleExtras from '../components/title/TitleExtras.vue';
import TitleActions from '../components/title/TitleActions.vue';
import AddToListModal from '../components/title/AddToListModal.vue';
import { truncateDescription, usePageMeta } from '../services/SeoMeta.js';

const route = useRoute();
const showReview = ref(false);
const dataRepo = new DataRepository();
const workerClient = new WorkerClient();
const settingsStore = useSettingsStore();

const title = ref<TitleDetail | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const showAddModal = ref(false);
const trailerStats = ref<TrailerStats | null>(null);

const mediaType = computed(() => route.params.type as MediaType);
const titleId = computed(() => parseInt(route.params.id as string, 10));

// Target date for countdown: next episode date or digital/theatrical date
const targetCountdownDate = computed(() => {
  if (!title.value) return '';
  if (title.value.type === 'tv' && title.value.nextEpisodeToAir?.airDate) {
    return title.value.nextEpisodeToAir.airDate;
  }
  return title.value.digitalDate || title.value.theatricalDate || '';
});

const { countdown } = useCountdown(() => targetCountdownDate.value);

async function loadTitle() {
  loading.value = true;
  error.value = null;
  try {
    // 1. Attempt loading from git data branch
    let detail = await dataRepo.getTitleDetail(mediaType.value, titleId.value);

    // 2. If not found in git data branch, fall back to Cloudflare Worker
    if (!detail) {
      detail = await workerClient.getTitleDetail(mediaType.value, titleId.value);
    }

    title.value = detail;
    trailerStats.value = null;

    // Trailer statistics are optional and live in a separate file.
    const statsFile = await dataRepo.getTrailerStats();
    trailerStats.value = statsFile?.entries?.[`${mediaType.value}-${titleId.value}`] ?? null;
  } catch (err) {
    error.value = 'اطلاعات این عنوان در دسترس نیست یا بارگذاری با خطا مواجه شد.';
    console.error('[TitleDetail] Error:', err);
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  loadTitle();
});

watch(() => route.params.id, () => {
  loadTitle();
});

const omdb = computed(() => title.value?.omdb ?? null);

/** Same wording the prerender step writes, so a rendered page never contradicts it. */
const seoName = computed(() => title.value?.translations.faTitle || title.value?.title || '');

const seoYear = computed(() => {
  const year = title.value?.omdb?.year;
  if (year) return year;
  const date = title.value?.theatricalDate || title.value?.digitalDate;
  return date ? date.slice(0, 4) : '';
});

usePageMeta(() => {
  const detail = title.value;
  if (!detail) return null;

  const name = seoName.value;
  const overview = detail.translations.faOverview || detail.overview || detail.omdb?.plot || '';
  const genres = detail.genres.map((genre) => genre.name).slice(0, 3).join('، ');
  const typeLabel = detail.type === 'movie' ? 'فیلم' : 'سریال';
  const year = seoYear.value;

  return {
    title: `${name}${year ? ` (${year})` : ''} | تاریخ اکران و انتشار آنلاین`,
    description: overview
      ? truncateDescription(overview)
      : `${name}، ${typeLabel}${genres ? ` ${genres}` : ''}؛ تاریخ اکران سینمایی، انتشار آنلاین، بازیگران و امتیاز IMDb.`,
    canonicalPath: `/title/${detail.type}/${detail.id}/`,
    robots: 'index'
  };
});

// The card is split into a scores grid and a details block; both the grid and
// the divider before details are omitted when the API has nothing to show.
const hasOmdbScores = computed(() => {
  const o = omdb.value;
  return Boolean(o && (o.imdbRating !== undefined || o.rtScore !== undefined || o.metascore !== undefined));
});
const hasOmdbDetails = computed(() => Boolean(omdb.value?.awards || omdb.value?.imdbVotes));

const primaryTrailer = computed(() => {
  // The stats file stores the trailer that the numbers belong to; prefer it so
  // the link and the statistics always match.
  if (trailerStats.value?.key) return { key: trailerStats.value.key };

  if (title.value?.primaryTrailer) return title.value.primaryTrailer;

  if (!title.value?.videos) return null;
  return (
    title.value.videos.find((v) => v.type === 'Trailer' && v.official) ||
    title.value.videos.find((v) => v.type === 'Trailer') ||
    title.value.videos[0] ||
    null
  );
});

const primaryTrailerPath = computed(() =>
  primaryTrailer.value
    ? trailerPagePath(mediaType.value, titleId.value, primaryTrailer.value.key)
    : ''
);

function compactNumber(value: number): string {
  const trim = (n: number): string => n.toFixed(1).replace(/\.0$/, '');
  if (value >= 1_000_000) return `${trim(value / 1_000_000)} میلیون`;
  if (value >= 1000) return `${trim(value / 1000)} هزار`;
  return String(value);
}

function formatCount(value: number): string {
  return PersianUtils.toPersianDigits(compactNumber(value));
}

function getBackdrop(path: string | null): string {
  // The hero backdrop sits at 25% opacity behind a gradient, so w300 is plenty.
  // Larger variants (w780+) are 120-300 KB, and on some routes to Cloudflare
  // (Frankfurt from Iran) any response over ~90 KB is cut off mid-body, which
  // left the image loading forever. Keeping every image under that size avoids
  // the problem entirely.
  return workerClient.getImageUrl('w300', path);
}

function getPoster(path: string | null): string {
  // w342 is sharp enough for the hero card and much lighter on slow links.
  return workerClient.getImageUrl('w342', path);
}
</script>

<template>
  <div class="space-y-8">
    <!-- Loading Skeleton -->
    <div v-if="loading" class="space-y-6">
      <div class="h-64 sm:h-96 bg-slate-900 rounded-3xl animate-pulse"></div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <SkeletonCard />
        <div class="md:col-span-2 space-y-4">
          <div class="h-8 bg-slate-800 rounded w-2/3 animate-pulse"></div>
          <div class="h-4 bg-slate-800 rounded w-full animate-pulse"></div>
          <div class="h-4 bg-slate-800 rounded w-5/6 animate-pulse"></div>
        </div>
      </div>
    </div>

    <!-- Error State -->
    <div
      v-else-if="error || !title"
      class="p-8 text-center rounded-2xl border border-rose-800/40 bg-rose-950/20 text-rose-300 space-y-4"
    >
      <p class="text-sm">{{ error || 'عنوان یافت نشد.' }}</p>
      <router-link
        to="/"
        class="inline-block px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
      >
        بازگشت به تقویم
      </router-link>
    </div>

    <!-- Main Content -->
    <div v-else class="space-y-6 sm:space-y-8">
      <!-- Hero Banner with Backdrop -->
      <div class="relative rounded-3xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl min-h-[340px] md:min-h-[440px] flex items-end">
        <!-- Backdrop Image with Gradient Overlay -->
        <div v-if="title.backdropPath" class="absolute inset-0 z-0">
          <div class="absolute inset-0 opacity-25 blur-[1px]">
            <PosterImage
              :src="getBackdrop(title.backdropPath)"
              :alt="title.title"
              sizes="100vw"
            />
          </div>
          <div class="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent"></div>
        </div>

        <!-- Banner Content -->
        <div class="relative z-10 w-full p-4 sm:p-6 md:p-8 flex flex-col md:flex-row items-center md:items-end gap-5 md:gap-8">
          <!-- Poster -->
          <div class="w-36 sm:w-48 md:w-56 shrink-0 aspect-[2/3] rounded-2xl overflow-hidden shadow-2xl border-2 border-slate-700/80 bg-slate-800">
            <PosterImage
              :src="getPoster(title.posterPath)"
              :alt="title.title"
              :icon-size="48"
              sizes="(max-width: 640px) 144px, (max-width: 768px) 192px, 224px"
              eager
            />
          </div>

          <!-- Title Details Header -->
          <div class="flex-1 space-y-3 text-center md:text-right w-full min-w-0">
            <!-- Badges Row -->
            <div class="flex flex-wrap items-center justify-center md:justify-start gap-1.5 sm:gap-2">
              <span
                class="px-2.5 py-1 rounded-lg text-xs font-bold"
                :class="title.type === 'movie' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'"
              >
                {{ title.type === 'movie' ? 'فیلم سینمایی' : 'سریال تلویزیونی' }}
              </span>
              <span class="px-2.5 py-1 rounded-lg text-xs bg-slate-800 text-slate-300 border border-slate-700">
                {{ title.status }}
              </span>
              <span v-if="title.runtime" class="px-2.5 py-1 rounded-lg text-xs bg-slate-800 text-slate-300 border border-slate-700">
                {{ PersianUtils.toPersianDigits(title.runtime) }} دقیقه
              </span>
              <div class="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
                <SvgIcon name="star" size="14" className="text-amber-400 fill-amber-400" />
                <span>{{ PersianUtils.toPersianDigits(title.rating) }}</span>
                <span class="text-slate-500 text-[10px] font-normal">({{ PersianUtils.toPersianDigits(title.voteCount) }})</span>
              </div>
              <div
                v-if="title.popularity"
                class="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs bg-slate-800 text-slate-300 border border-slate-700"
                title="محبوبیت روزانه در TMDB"
              >
                <span class="text-slate-500 text-[10px]">محبوبیت</span>
                <span class="font-bold">{{ PersianUtils.toPersianDigits(Math.round(title.popularity * 10) / 10) }}</span>
              </div>
            </div>

            <!-- Title -->
            <div class="space-y-1">
              <h1 class="text-xl sm:text-3xl md:text-4xl font-extrabold text-slate-100 tracking-tight leading-snug break-words text-center md:text-right" dir="ltr">
                {{ title.title || title.originalTitle }}
              </h1>
            </div>

            <p v-if="title.translations.faTitle && title.translations.faTitle !== title.title" class="text-sm text-slate-300">
              {{ title.translations.faTitle }}
            </p>

            <!-- Tagline -->
            <p v-if="title.tagline" class="text-xs sm:text-sm text-amber-400/90 italic font-medium">
              «{{ title.tagline }}»
            </p>

            <TitleActions
              :title="title"
              :trailer-key="primaryTrailer?.key"
              @add-to-list="showAddModal = true"
              @review="showReview = true"
            />
          </div>
        </div>
      </div>

      <!-- Live Release Countdown Banner -->
      <div
        v-if="!countdown.isPast"
        class="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200"
      >
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
            <SvgIcon name="clock" size="20" />
          </div>
          <div>
            <span class="text-xs font-semibold text-amber-400 block">شمارش معکوس زنده تا انتشار:</span>
            <h4 class="text-sm font-bold text-slate-100">
              {{ title.type === 'tv' && title.nextEpisodeToAir ? 'پخش قسمت جدید' : 'انتشار نسخه آنلاین/سینمایی' }}
            </h4>
          </div>
        </div>

        <div class="text-xs sm:text-sm font-extrabold text-amber-300 bg-slate-950/80 border border-amber-500/30 px-3.5 py-2 rounded-xl text-center w-full sm:w-auto">
          {{ countdown.formatted }}
        </div>
      </div>

      <!-- Gap Days Badge -->
      <div v-if="title.gapDays !== null">
        <GapBadge
          :gap-days="title.gapDays"
          :theatrical-date="title.theatricalDate"
          :digital-date="title.digitalDate"
        />
      </div>

      <!-- Overview and Details Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
        <!-- Main Description and Timeline (2 cols) -->
        <div class="lg:col-span-2 space-y-6">
          <!-- Overview -->
          <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5 space-y-3">
            <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
              <span class="h-2 w-2 rounded-full bg-amber-400 shrink-0"></span>
              <span>خلاصه داستان</span>
            </h3>
            <p class="text-sm text-slate-300 leading-relaxed font-normal">
              {{ TitleFacts.overview(title) || 'خلاصه داستانی برای این اثر به زبان فارسی ثبت نشده است.'  }}
            </p>
          </div>

          <!-- Chronological Release Timeline -->
          <ReleaseTimeline
            :release-dates="title.releaseDates"
            :default-region="settingsStore.selectedRegion"
          />

          <!-- Watch Providers -->
          <WatchProviders
            :watch-providers="title.watchProviders"
            :default-region="settingsStore.selectedRegion"
          />

          <!-- TV Series Seasons and Episodes -->
          <SeasonList
            v-if="title.type === 'tv' && title.seasons"
            :seasons="title.seasons"
            :next-episode="title.nextEpisodeToAir"
            :last-episode="title.lastEpisodeToAir"
            :episodes="title.episodes"
          />

          <!-- Cast -->
          <CastList :cast="title.cast" />

          <!-- Crew -->
          <CrewList v-if="title.crew && title.crew.length > 0" :crew="title.crew" />
        </div>

        <!-- Sidebar Meta Info (1 col) -->
        <div class="space-y-6">
          <div v-if="trailerStats" class="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5 space-y-4 text-xs">
            <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
                <SvgIcon name="play" size="14" class-name="text-red-500" />
                <span>آمار تریلر یوتیوب</span>
              </h3>
              <router-link
                v-if="primaryTrailer && primaryTrailerPath"
                :to="primaryTrailerPath"
                class="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:underline"
              >
                <span>صفحه تریلر</span>
                <SvgIcon name="chevron-left" size="11" />
              </router-link>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                <span class="block text-[10px] text-slate-400">بازدید</span>
                <span class="mt-0.5 block text-sm font-extrabold text-slate-100">{{ formatCount(trailerStats.views) }}</span>
              </div>
              <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                <span class="block text-[10px] text-slate-400">لایک</span>
                <span class="mt-0.5 block text-sm font-extrabold text-slate-100">{{ formatCount(trailerStats.likes) }}</span>
              </div>
              <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                <span class="block text-[10px] text-slate-400">دیسلایک</span>
                <span class="mt-0.5 block text-sm font-extrabold text-slate-100">{{ formatCount(trailerStats.dislikes) }}</span>
              </div>
              <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                <span class="block text-[10px] text-slate-400">امتیاز تریلر</span>
                <span class="mt-0.5 block text-sm font-extrabold text-slate-100">
                  {{ PersianUtils.toPersianDigits(trailerStats.rating) }}
                  <span class="text-[10px] font-normal text-slate-500">از ۵</span>
                </span>
              </div>
            </div>
          </div>

          <div
            v-if="omdb"
            class="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5 space-y-4 text-xs"
          >
            <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
                <SvgIcon name="star" size="14" class-name="text-amber-400" />
                <span>امتیازهای جهانی</span>
              </h3>
              <span class="text-[10px] text-slate-500">منتقدان و کاربران</span>
            </div>

            <div v-if="hasOmdbScores" class="grid grid-cols-3 gap-2">
              <div v-if="omdb.imdbRating !== undefined" class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-center">
                <span class="block text-[10px] text-slate-400">IMDb</span>
                <span class="mt-0.5 block text-base font-extrabold text-amber-300">
                  {{ PersianUtils.toPersianDigits(omdb.imdbRating) }}
                </span>
                <span class="block text-[9px] text-slate-500">از ۱۰</span>
              </div>
              <div v-if="omdb.rtScore !== undefined" class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-center">
                <span class="block text-[10px] text-slate-400">Rotten Tomatoes</span>
                <span class="mt-0.5 block text-base font-extrabold text-rose-300">
                  {{ PersianUtils.toPersianDigits(omdb.rtScore) }}٪
                </span>
                <span class="block text-[9px] text-slate-500">منتقدان</span>
              </div>
              <div v-if="omdb.metascore !== undefined" class="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-center">
                <span class="block text-[10px] text-slate-400">Metacritic</span>
                <span class="mt-0.5 block text-base font-extrabold text-cyan-300">
                  {{ PersianUtils.toPersianDigits(omdb.metascore) }}
                </span>
                <span class="block text-[9px] text-slate-500">از ۱۰۰</span>
              </div>
            </div>

            <div v-if="hasOmdbDetails" class="space-y-2" :class="hasOmdbScores ? 'border-t border-slate-800 pt-3' : ''">
              <div v-if="omdb.awards" class="space-y-1">
                <span class="block text-slate-400">جوایز:</span>
                <span class="block leading-relaxed text-slate-200" dir="ltr">{{ omdb.awards }}</span>
              </div>
              <div v-if="omdb.imdbVotes" class="flex items-center justify-between gap-3">
                <span class="shrink-0 text-slate-400">تعداد رأی IMDb:</span>
                <span class="font-semibold text-slate-200">{{ formatCount(omdb.imdbVotes) }}</span>
              </div>
            </div>
          </div>

          <div v-if="title.keywords.length" class="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5 space-y-3 text-xs">
            <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
              <span class="h-2 w-2 rounded-full bg-amber-400 shrink-0"></span>
              <span>کلیدواژه‌ها</span>
            </h3>
            <div class="flex flex-wrap gap-1.5">
              <span v-for="k in title.keywords" :key="k" class="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">{{ k }}</span>
            </div>
          </div>

        </div>
      </div>

      <TitleExtras :title="title" />
    </div>

    <!-- Add to List Modal Dialog -->
    <BaseModal v-if="title" :show="showReview" title="ثبت نظر" @close="showReview = false">
      <ReviewEditor
        v-if="showReview"
        :key="`${title.type}_${title.id}`"
        :target="{ type: title.type, id: title.id, title: title.title || title.originalTitle, posterPath: title.posterPath, releaseDate: title.theatricalDate ?? title.digitalDate ?? '' }"
      />
    </BaseModal>
    <AddToListModal
      v-if="title"
      :show="showAddModal"
      :type="title.type"
      :id="title.id"
      :title="title.title || title.originalTitle"
      :poster-path="title.posterPath"
      @close="showAddModal = false"
    />
  </div>
</template>
