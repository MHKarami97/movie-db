<script setup lang="ts">
import { computed } from 'vue';
import { PersonIndexEntry, PersonSearchResult } from '../../types/index.js';
import { WorkerClient } from '../../services/WorkerClient.js';
import { PERSON_ROLE_LABELS, getDepartmentLabel } from '../../services/PeopleFilters.js';
import { PersianUtils } from '../../services/PersianUtils.js';
import PosterImage from '../common/PosterImage.vue';
import SvgIcon from '../common/SvgIcon.vue';

const props = defineProps<{
  person: PersonIndexEntry | PersonSearchResult;
}>();

const workerClient = new WorkerClient();

const indexEntry = computed<PersonIndexEntry | null>(() =>
  'creditCount' in props.person ? props.person : null
);
const searchEntry = computed<PersonSearchResult | null>(() =>
  'creditCount' in props.person ? null : props.person
);
const profileUrl = computed(() => workerClient.getImageUrl('w185', props.person.profilePath));
const roleLabels = computed(() =>
  indexEntry.value ? indexEntry.value.roles.map((role) => PERSON_ROLE_LABELS[role]) : []
);
const departmentLabel = computed(() => getDepartmentLabel(searchEntry.value?.knownForDepartment));
const knownForTitles = computed(() =>
  (searchEntry.value?.knownFor ?? []).slice(0, 2).map((item) => item.title)
);
</script>

<template>
  <router-link
    :to="`/person/${person.id}/`"
    class="group flex flex-col gap-3.5 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 transition hover:border-amber-400/40 hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
  >
    <div class="flex items-start gap-3.5">
      <div class="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-full border-2 border-slate-700 bg-slate-800 transition group-hover:border-amber-400/60">
        <PosterImage
          :src="profileUrl"
          :alt="person.name"
          placeholder-icon="user"
          :icon-size="30"
          sizes="72px"
        />
      </div>

      <div class="min-w-0 flex-1 space-y-1.5">
        <h3
          class="truncate text-sm font-bold text-slate-100 transition group-hover:text-amber-400"
          :title="person.name"
        >
          {{ person.name }}
        </h3>

        <div class="flex flex-wrap items-center gap-1.5">
          <template v-if="indexEntry">
            <span
              v-for="label in roleLabels"
              :key="label"
              class="rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
            >
              {{ label }}
            </span>
          </template>
          <span
            v-else-if="departmentLabel"
            class="rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
          >
            {{ departmentLabel }}
          </span>
        </div>
      </div>

      <SvgIcon
        name="chevron-left"
        size="16"
        className="mt-1 shrink-0 text-slate-600 transition group-hover:text-amber-400"
      />
    </div>

    <template v-if="indexEntry">
      <div class="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2.5 text-center">
        <div class="rounded-lg bg-slate-950/50 px-1 py-1.5">
          <span class="block text-[10px] text-slate-500">فیلم</span>
          <span class="text-xs font-bold text-slate-200">
            {{ PersianUtils.toPersianDigits(indexEntry.movieCount) }}
          </span>
        </div>
        <div class="rounded-lg bg-slate-950/50 px-1 py-1.5">
          <span class="block text-[10px] text-slate-500">سریال</span>
          <span class="text-xs font-bold text-slate-200">
            {{ PersianUtils.toPersianDigits(indexEntry.tvCount) }}
          </span>
        </div>
        <div class="rounded-lg bg-slate-950/50 px-1 py-1.5">
          <span class="block text-[10px] text-slate-500">میانگین امتیاز</span>
          <span class="inline-flex items-center justify-center gap-1 text-xs font-bold text-amber-400">
            <SvgIcon
              v-if="indexEntry.rating > 0"
              name="star"
              size="11"
              className="fill-amber-400 text-amber-400"
            />
            <span>{{ indexEntry.rating > 0 ? PersianUtils.toPersianDigits(indexEntry.rating.toFixed(1)) : '—' }}</span>
          </span>
        </div>
      </div>
    </template>

    <template v-else>
      <div
        v-if="knownForTitles.length > 0 || (searchEntry?.popularity ?? 0) > 0"
        class="space-y-1.5 border-t border-slate-800/80 pt-2.5"
      >
        <div v-if="knownForTitles.length > 0" class="flex flex-wrap gap-1.5">
          <span
            v-for="title in knownForTitles"
            :key="title"
            class="max-w-full truncate rounded-md border border-slate-700/70 bg-slate-950/50 px-1.5 py-0.5 text-[10px] text-slate-400"
            :title="title"
          >
            {{ title }}
          </span>
        </div>
        <div
          v-if="(searchEntry?.popularity ?? 0) > 0"
          class="flex items-center justify-between text-[10px] text-slate-500"
        >
          <span>محبوبیت</span>
          <span class="font-bold text-slate-300">
            {{ PersianUtils.toPersianDigits(Math.round(searchEntry?.popularity ?? 0)) }}
          </span>
        </div>
      </div>
    </template>
  </router-link>
</template>
