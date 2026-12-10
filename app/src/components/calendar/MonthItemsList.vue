<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useCalendarStore } from '../../stores/calendarStore.js';
import { useCalendarFilterStore } from '../../stores/calendarFilterStore.js';
import { JsonLocalStorage } from '../../services/JsonLocalStorage.js';
import { WorkerClient } from '../../services/WorkerClient.js';
import { JALALI_WEEK_DAYS } from '../../services/JalaliDateService.js';
import { PersianUtils } from '../../services/PersianUtils.js';
import { CalendarDayCell } from '../../services/interfaces.js';
import SvgIcon from '../common/SvgIcon.vue';
import EmptyState from '../common/EmptyState.vue';
import PosterImage from '../common/PosterImage.vue';

const STORAGE_KEY = 'calendar_month_items_open_v1';

const calendarStore = useCalendarStore();
const filterStore = useCalendarFilterStore();
const workerClient = new WorkerClient();
const storage = new JsonLocalStorage();

// Remember whether the user expanded the month list, so it stays open on
// later visits.
const isOpen = ref<boolean>(storage.read<boolean>(STORAGE_KEY, false));
watch(isOpen, (open) => storage.write(STORAGE_KEY, open));

const totalCount = computed<number>(() => calendarStore.monthItemsCount);

function getPoster(path: string | null): string {
  return workerClient.getImageUrl('w185', path);
}

function weekdayName(cell: CalendarDayCell): string {
  const day = new Date(`${cell.dateIso}T00:00:00`).getDay();
  return JALALI_WEEK_DAYS[(day + 1) % 7]?.name ?? '';
}
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
    <button
      type="button"
      class="flex w-full items-center justify-between gap-3 p-4 text-right transition hover:bg-slate-800/40"
      :aria-expanded="isOpen"
      aria-controls="month-items-panel"
      @click="isOpen = !isOpen"
    >
      <span class="flex min-w-0 items-center gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition"
          :class="isOpen ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-slate-800 bg-slate-800/60 text-slate-400'"
        >
          <SvgIcon name="calendar" size="20" />
        </span>
        <span class="min-w-0">
          <span class="block text-sm font-bold text-slate-100">
            همه عناوین {{ calendarStore.currentMonthName }}
          </span>
          <span class="mt-0.5 block text-[11px] text-slate-400">
            <template v-if="totalCount > 0">
              {{ PersianUtils.toPersianDigits(totalCount) }} عنوان با فیلترهای فعلی
            </template>
            <template v-else>با فیلترهای فعلی عنوانی در این ماه نیست</template>
          </span>
        </span>
      </span>

      <span class="flex shrink-0 items-center gap-2">
        <span class="hidden rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-amber-400 sm:inline-block">
          {{ PersianUtils.toPersianDigits(totalCount) }}
        </span>
        <span
          class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-400 transition"
        >
          <SvgIcon
            name="chevron-down"
            size="16"
            class-name="transition-transform duration-200"
            :class="isOpen ? 'rotate-180' : ''"
          />
        </span>
      </span>
    </button>

    <div v-if="isOpen" id="month-items-panel" class="border-t border-slate-800 p-4">
      <EmptyState
        v-if="calendarStore.monthItemsByDate.length === 0"
        icon="calendar"
        :title="filterStore.hasActiveFilters ? 'با فیلترهای فعلی عنوانی در این ماه نیست' : 'عنوانی برای این ماه ثبت نشده است'"
        :description="filterStore.hasActiveFilters ? 'فیلترها را ریست کنید یا ماه دیگری را انتخاب کنید.' : 'می‌توانید به ماه‌های دیگر بروید.'"
        :action-text="filterStore.hasActiveFilters ? 'ریست فیلتر' : undefined"
        @action="filterStore.reset()"
      />

      <div v-else class="space-y-5">
        <div
          v-for="group in calendarStore.monthItemsByDate"
          :key="group.cell.dateIso"
          class="space-y-2.5"
        >
          <div class="flex items-center gap-2">
            <span class="rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-bold text-amber-300">
              {{ group.cell.persianDayText }} {{ calendarStore.currentMonthName }}
            </span>
            <span class="text-[10px] text-slate-500">{{ weekdayName(group.cell) }}</span>
            <span
              v-if="group.cell.isToday"
              class="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300"
            >
              امروز
            </span>
            <span class="h-px flex-1 bg-slate-800"></span>
            <span class="text-[10px] text-slate-500">
              {{ PersianUtils.toPersianDigits(group.items.length) }} عنوان
            </span>
          </div>

          <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <router-link
              v-for="item in group.items"
              :key="item.type + '-' + item.id"
              :to="`/title/${item.type}/${item.id}`"
              class="group flex min-w-0 items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-950/40 p-2.5 transition hover:border-slate-700 hover:bg-slate-800/50"
            >
              <div class="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-slate-800 ring-1 ring-slate-700/60">
                <PosterImage
                  :src="getPoster(item.posterPath)"
                  :alt="item.title"
                  :icon-size="18"
                  sizes="48px"
                  img-class="group-hover:scale-105 transition duration-300"
                />
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1">
                  <span
                    class="rounded px-1.5 py-0.5 text-[9px] font-bold"
                    :class="item.type === 'movie' ? 'bg-amber-500/15 text-amber-300' : 'bg-cyan-500/15 text-cyan-300'"
                  >
                    {{ item.type === 'movie' ? 'فیلم' : 'سریال' }}
                  </span>
                  <span
                    v-if="item.hasTrailer"
                    class="inline-flex items-center gap-0.5 rounded bg-rose-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-rose-300"
                  >
                    <SvgIcon name="play" size="9" />
                    تریلر
                  </span>
                </div>

                <h4
                  class="mt-1 truncate text-xs font-bold text-slate-100 transition group-hover:text-amber-400"
                  dir="ltr"
                >
                  {{ item.title || item.originalTitle }}
                </h4>

                <div class="mt-1 flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                  <SvgIcon name="star" size="12" class-name="fill-amber-400" />
                  <span>{{ PersianUtils.toPersianDigits(item.rating) }}</span>
                  <span class="text-[9px] font-normal text-slate-500">
                    ({{ PersianUtils.toPersianDigits(item.voteCount) }})
                  </span>
                </div>
              </div>
            </router-link>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
