<script setup lang="ts">
import { CastMember } from '../../types/index.js';
import { WorkerClient } from '../../services/WorkerClient.js';
import PosterImage from '../common/PosterImage.vue';
import CollapsibleSection from '../common/CollapsibleSection.vue';

defineProps<{
  cast: CastMember[];
}>();

const workerClient = new WorkerClient();

function getProfile(path: string | null): string {
  // Faces are shown at 64px; w154 is enough and keeps title-page traffic lighter.
  return workerClient.getImageUrl('w154', path);
}
</script>

<template>
  <CollapsibleSection
    v-if="cast.length > 0"
    title="بازیگران"
    :count="cast.length"
    open
    persist-key="title-cast"
    accent="bg-amber-400"
  >
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
      <router-link
        v-for="member in cast"
        :key="member.id"
        :to="`/person/${member.id}/`"
        class="flex flex-col items-center text-center p-3 rounded-2xl border border-slate-800 bg-slate-900/40 hover:bg-slate-800/60 transition group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        <div class="h-16 w-16 rounded-full overflow-hidden bg-slate-800 border-2 border-slate-700 group-hover:border-amber-400/60 transition mb-2.5">
          <PosterImage
            :src="getProfile(member.profilePath)"
            :alt="member.name"
            placeholder-icon="user"
            :icon-size="26"
            sizes="64px"
          />
        </div>

        <span class="text-xs font-bold text-slate-200 truncate w-full group-hover:text-amber-400 transition">
          {{ member.name }}
        </span>
        <span class="text-[11px] text-slate-400 truncate w-full mt-0.5">
          {{ member.character }}
        </span>
      </router-link>
    </div>
  </CollapsibleSection>
</template>
