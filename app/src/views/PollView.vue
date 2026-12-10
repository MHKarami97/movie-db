<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { CalendarItem, PollEntry } from '../types/index.js';
import { DataRepository } from '../services/DataRepository.js';
import { JalaliDateService } from '../services/JalaliDateService.js';
import { WorkerClient } from '../services/WorkerClient.js';
import { PersianUtils } from '../services/PersianUtils.js';
import { usePollStore } from '../stores/pollStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';
import PosterImage from '../components/common/PosterImage.vue';
import SvgIcon from '../components/common/SvgIcon.vue';
import EmptyState from '../components/common/EmptyState.vue';

const dataRepo = new DataRepository();
const dateService = new JalaliDateService();
const workerClient = new WorkerClient();
const pollStore = usePollStore();
const settingsStore = useSettingsStore();

const loading = ref(true);
const items = ref<CalendarItem[]>([]);
const drafts = ref<Record<string, PollEntry>>({});
const savingKey = ref<string | null>(null);
const windowLabel = ref('');

function itemKey(type: string, id: number): string {
  return `${type}_${id}`;
}

function addJalaliMonths(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  const index = jy * 12 + (jm - 1) + delta;
  return { jy: Math.floor(index / 12), jm: (index % 12) + 1 };
}

function isoDate(gy: number, gm: number, gd: number): string {
  return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

function defaultDraft(item: CalendarItem): PollEntry {
  return {
    type: item.type,
    id: item.id,
    title: item.title || item.originalTitle,
    posterPath: item.posterPath,
    releaseDate: item.date,
    watched: false,
    rating: null,
    comment: '',
    updatedAt: 0
  };
}

async function loadPollItems(): Promise<void> {
  loading.value = true;
  try {
    await pollStore.loadAll();

    const today = dateService.toJalaali(new Date());
    const firstMonth = addJalaliMonths(today.jy, today.jm, -3);
    const start = dateService.toGregorian(firstMonth.jy, firstMonth.jm, 1);
    const currentGrid = dateService.getMonthGrid(today.jy, today.jm).filter((c) => c.isCurrentMonth);
    const endIso = currentGrid[currentGrid.length - 1]?.dateIso ?? isoDate(start.gy, start.gm, start.gd);
    const startIso = isoDate(start.gy, start.gm, start.gd);

    windowLabel.value = `${dateService.formatJalali(startIso)} تا ${dateService.formatJalali(endIso)}`;

    // A Jalali range spans several Gregorian months; fetch each once and
    // deduplicate by title, keeping the latest release date inside the range.
    const monthKeys: string[] = [];
    let cursor = new Date(start.gy, start.gm - 1, 1);
    const end = new Date(`${endIso}T00:00:00`);
    while (cursor <= end) {
      monthKeys.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`);
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }

    const months = await Promise.all(monthKeys.map((key) => dataRepo.getCalendarMonth(key)));
    const map = new Map<string, CalendarItem>();

    for (const item of months.flat()) {
      if (item.type !== 'movie') continue;
      if (item.date < startIso || item.date > endIso) continue;

      const key = itemKey(item.type, item.id);
      const existing = map.get(key);
      if (!existing || item.date > existing.date) map.set(key, item);
    }

    items.value = Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));

    const nextDrafts: Record<string, PollEntry> = {};
    for (const item of items.value) {
      const existing = pollStore.getEntry(item.type, item.id);
      nextDrafts[itemKey(item.type, item.id)] = existing
        ? { ...existing }
        : defaultDraft(item);
    }
    drafts.value = nextDrafts;
  } finally {
    loading.value = false;
  }
}

const rows = computed(() =>
  items.value
    .map((item) => ({ item, draft: drafts.value[itemKey(item.type, item.id)] }))
    .filter((row): row is { item: CalendarItem; draft: PollEntry } => Boolean(row.draft))
);

const scopeStats = computed(() => {
  let watched = 0;
  let rated = 0;
  let total = 0;

  for (const item of items.value) {
    const draft = drafts.value[itemKey(item.type, item.id)];
    if (!draft) continue;
    if (draft.watched) watched++;
    if (draft.rating !== null) {
      rated++;
      total += draft.rating;
    }
  }

  return {
    watched,
    rated,
    average: rated > 0 ? Math.round((total / rated) * 10) / 10 : null
  };
});

onMounted(() => {
  loadPollItems();
});

function posterFor(item: CalendarItem): string {
  return workerClient.getImageUrl('w185', item.posterPath);
}

function formatDate(iso: string): string {
  return dateService.formatJalali(iso);
}

async function saveDraft(row: { item: CalendarItem; draft: PollEntry }): Promise<void> {
  const key = itemKey(row.item.type, row.item.id);
  savingKey.value = key;
  try {
    const saved = await pollStore.save({ ...row.draft });
    drafts.value[key] = { ...saved };
  } finally {
    savingKey.value = null;
  }
}

async function toggleWatched(row: { item: CalendarItem; draft: PollEntry }): Promise<void> {
  row.draft.watched = !row.draft.watched;
  await saveDraft(row);
}

async function setRating(row: { item: CalendarItem; draft: PollEntry }, rating: number): Promise<void> {
  row.draft.rating = row.draft.rating === rating ? null : rating;
  if (row.draft.rating !== null) row.draft.watched = true;
  await saveDraft(row);
}

async function saveComment(row: { item: CalendarItem; draft: PollEntry }): Promise<void> {
  await saveDraft(row);
}

async function clearEntry(row: { item: CalendarItem; draft: PollEntry }): Promise<void> {
  const key = itemKey(row.item.type, row.item.id);
  await pollStore.remove(row.item.type, row.item.id);
  drafts.value[key] = defaultDraft(row.item);
}

function hasContent(draft: PollEntry): boolean {
  return draft.watched || draft.rating !== null || draft.comment.trim() !== '';
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 class="text-xl font-black text-slate-100 flex items-center gap-2">
          <SvgIcon name="star" size="20" class-name="text-amber-400" />
          <span>نظرسنجی من</span>
        </h2>
        <p class="mt-1 text-xs leading-relaxed text-slate-400">
          {{ settingsStore.profile.name ? `${settingsStore.profile.name} عزیز، ` : '' }}
          فیلم‌هایی را که دیده‌اید علامت بزنید و امتیاز و نظر شخصی خودتان را ثبت کنید.
        </p>
      </div>

      <router-link
        to="/settings"
        class="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:text-slate-100"
      >
        <SvgIcon name="user" size="14" />
        <span>{{ settingsStore.profile.name || 'تنظیم نام در پروفایل' }}</span>
      </router-link>
    </div>

    <div class="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs leading-relaxed text-amber-200/90">
      این صفحه فعلاً خصوصی است: «دیدم»، امتیاز و نظر شما فقط روی همین دستگاه ذخیره می‌شود
      و به هیچ سروری ارسال نمی‌شود. برای انتقال به دستگاه دیگر از «تنظیمات ← داده‌ها و پشتیبان» خروجی JSON بگیرید.
    </div>

    <div class="grid grid-cols-3 gap-2 sm:gap-3">
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
        <span class="block text-[10px] text-slate-400">دیده‌ام</span>
        <span class="mt-1 block text-lg font-extrabold text-emerald-300">
          {{ PersianUtils.toPersianDigits(scopeStats.watched) }}
        </span>
      </div>
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
        <span class="block text-[10px] text-slate-400">امتیاز داده‌ام</span>
        <span class="mt-1 block text-lg font-extrabold text-amber-300">
          {{ PersianUtils.toPersianDigits(scopeStats.rated) }}
        </span>
      </div>
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3 text-center">
        <span class="block text-[10px] text-slate-400">میانگین امتیاز من</span>
        <span class="mt-1 block text-lg font-extrabold text-cyan-300">
          {{ scopeStats.average === null ? '—' : PersianUtils.toPersianDigits(scopeStats.average) }}
        </span>
      </div>
    </div>

    <div class="flex items-center justify-between gap-3">
      <h3 class="text-sm font-bold text-slate-200">فیلم‌های ۳ ماه گذشته و ماه جاری</h3>
      <span class="text-[10px] text-slate-500">{{ windowLabel }}</span>
    </div>

    <div v-if="loading" class="space-y-3">
      <div v-for="i in 5" :key="i" class="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"></div>
    </div>

    <EmptyState
      v-else-if="rows.length === 0"
      icon="film"
      title="فیلمی در این بازه پیدا نشد"
      description="داده‌های تقویم سه ماه گذشته و ماه جاری هنوز برای این دستگاه بارگذاری نشده است."
    />

    <div v-else class="space-y-3">
      <article
        v-for="row in rows"
        :key="row.item.type + '-' + row.item.id"
        class="rounded-2xl border border-slate-800 bg-slate-900/40 p-3.5 transition hover:border-slate-700"
      >
        <div class="flex gap-3.5">
          <router-link
            :to="`/title/${row.item.type}/${row.item.id}`"
            class="group shrink-0 self-start"
            :aria-label="row.item.title"
          >
            <div class="relative h-16 w-16 overflow-hidden rounded-full border border-slate-700/80 ring-1 ring-slate-700/50">
              <PosterImage
                :src="posterFor(row.item)"
                :alt="row.item.title"
                :icon-size="22"
                sizes="64px"
                img-class="group-hover:scale-105 transition duration-300"
              />
            </div>
          </router-link>

          <div class="min-w-0 flex-1 space-y-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <router-link
                  :to="`/title/${row.item.type}/${row.item.id}`"
                  class="block truncate text-sm font-bold text-slate-100 transition hover:text-amber-400"
                  dir="ltr"
                >
                  {{ row.item.title || row.item.originalTitle }}
                </router-link>
                <span class="mt-0.5 block text-[11px] text-slate-500">{{ formatDate(row.item.date) }}</span>
              </div>

              <button
                type="button"
                role="switch"
                :aria-checked="row.draft.watched"
                @click="toggleWatched(row)"
                class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition"
                :class="
                  row.draft.watched
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                "
              >
                <SvgIcon :name="row.draft.watched ? 'check' : 'eye'" size="13" />
                <span>{{ row.draft.watched ? 'دیدم' : 'ندیدم' }}</span>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[11px] font-semibold text-slate-400">امتیاز من:</span>
              <div class="flex items-center gap-0.5" role="group" aria-label="امتیاز از ۱ تا ۵">
                <button
                  v-for="star in 5"
                  :key="star"
                  type="button"
                  @click="setRating(row, star)"
                  class="rounded-md p-1 transition hover:bg-slate-800/70"
                  :aria-label="`${star} ستاره`"
                  :aria-pressed="row.draft.rating === star"
                >
                  <SvgIcon
                    name="star"
                    size="18"
                    :className="
                      star <= (row.draft.rating ?? 0)
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-600 fill-transparent'
                    "
                  />
                </button>
              </div>
              <span v-if="row.draft.rating !== null" class="text-[11px] font-bold text-amber-300">
                {{ PersianUtils.toPersianDigits(row.draft.rating) }} از ۵
              </span>
            </div>

            <label class="block">
              <span class="sr-only">نظر شخصی</span>
              <textarea
                v-model="row.draft.comment"
                rows="2"
                maxlength="2000"
                placeholder="نظر شخصی شما (اختیاری، فقط روی همین دستگاه)..."
                class="w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs leading-relaxed text-slate-200 placeholder-slate-600 focus:border-amber-500 focus:outline-none"
                @blur="saveComment(row)"
              ></textarea>
            </label>

            <div class="flex items-center justify-between gap-2 text-[10px]">
              <span class="text-slate-500">
                <span v-if="savingKey === itemKey(row.item.type, row.item.id)" class="text-amber-400">در حال ذخیره...</span>
                <span v-else-if="hasContent(row.draft)" class="text-emerald-400">ذخیره شد (تغییرات خودکار ذخیره می‌شوند)</span>
                <span v-else>هنوز چیزی ثبت نشده است</span>
              </span>
              <button
                v-if="hasContent(row.draft)"
                type="button"
                @click="clearEntry(row)"
                class="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-rose-400 transition hover:bg-rose-500/10"
              >
                <SvgIcon name="trash" size="11" />
                <span>پاک کردن</span>
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
