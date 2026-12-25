<script setup lang="ts">
import { CrewMember } from '../../types/index.js';
import { WorkerClient } from '../../services/WorkerClient.js';
import { getJobLabel } from '../../services/PeopleFilters.js';
import PosterImage from '../common/PosterImage.vue';
import CollapsibleSection from '../common/CollapsibleSection.vue';

defineProps<{
  crew: CrewMember[];
}>();

const workerClient = new WorkerClient();

function getProfile(path: string | null): string {
  return workerClient.getImageUrl('w154', path);
}

// One row per person, with every job they did on the title merged together.
function groupedByPerson(crew: CrewMember[]): { member: CrewMember; jobs: string[] }[] {
  const map = new Map<number, { member: CrewMember; jobs: string[] }>();
  for (const member of crew) {
    let entry = map.get(member.id);
    if (!entry) {
      entry = { member, jobs: [] };
      map.set(member.id, entry);
    }
    const label = getJobLabel(member.job);
    if (label && !entry.jobs.includes(label)) entry.jobs.push(label);
  }
  return Array.from(map.values());
}
</script>

<template>
  <CollapsibleSection
    v-if="crew.length > 0"
    title="عوامل"
    :count="groupedByPerson(crew).length"
    open
    persist-key="title-crew"
    accent="bg-sky-400"
  >
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
      <router-link
        v-for="entry in groupedByPerson(crew)"
        :key="entry.member.id"
        :to="`/person/${entry.member.id}/`"
        class="flex flex-col items-center text-center p-3 rounded-2xl border border-slate-800 bg-slate-900/40 hover:bg-slate-800/60 transition group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        <div class="h-16 w-16 rounded-full overflow-hidden bg-slate-800 border-2 border-slate-700 group-hover:border-amber-400/60 transition mb-2.5">
          <PosterImage
            :src="getProfile(entry.member.profilePath)"
            :alt="entry.member.name"
            placeholder-icon="user"
            :icon-size="26"
            sizes="64px"
          />
        </div>

        <span class="text-xs font-bold text-slate-200 truncate w-full group-hover:text-amber-400 transition">
          {{ entry.member.name }}
        </span>
        <span class="text-[11px] text-slate-400 truncate w-full mt-0.5">
          {{ entry.jobs.join('، ') }}
        </span>
      </router-link>
    </div>
  </CollapsibleSection>
</template>
