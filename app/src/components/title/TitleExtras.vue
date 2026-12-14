<script setup lang="ts">
import { computed } from 'vue';
import { TitleFacts } from '../../services/TitleFacts.js';
import { WorkerClient } from '../../services/WorkerClient.js';
import { TitleDetail } from '../../types/index.js';
import CollapsibleSection from '../common/CollapsibleSection.vue';
import PosterImage from '../common/PosterImage.vue';

const props = defineProps<{ title: TitleDetail }>();
const images = new WorkerClient();
const facts = computed(() => TitleFacts.build(props.title));
const links = computed(() => TitleFacts.links(props.title));
const actors = computed(() => TitleFacts.cast(props.title));
const gallery = computed(() => [...(props.title.extra?.backdrops ?? []), ...(props.title.extra?.posters ?? [])]);
const image = (size: string, path: string | null) => images.getImageUrl(size, path);
const box = 'min-w-0 rounded-2xl border border-slate-800 bg-slate-900/40 p-4';
const heading = 'mb-3 text-sm font-bold text-slate-100';
</script>

<template>
  <div class="space-y-4 text-xs text-slate-300">
    <section :class="box">
      <h3 :class="heading">مشخصات اثر</h3>
      <dl class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="f in facts" :key="f.label" class="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2">
          <dt class="text-[10px] font-medium text-slate-400">{{ f.label }}</dt>
          <dd class="mt-0.5 break-words text-right text-[13px] font-semibold text-slate-100" dir="auto">{{ f.value }}</dd>
        </div>
      </dl>
      <div v-if="actors.length" class="mt-2 min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2">
        <span class="block text-[10px] font-medium text-slate-400">بازیگران</span>
        <p class="mt-0.5 break-words text-right text-[13px] font-semibold text-slate-100" dir="auto">{{ actors.join(', ') }}</p>
      </div>
      <div v-if="links.length" class="mt-3 flex flex-wrap items-center gap-2">
        <span class="text-[10px] text-slate-500">پیوندها:</span>
        <a v-for="l in links" :key="l.label" :href="l.value" target="_blank" rel="noopener noreferrer"
          class="rounded-md bg-slate-800 px-2 py-1 text-[11px] font-bold text-amber-400 transition hover:bg-slate-700">{{ l.label }}</a>
      </div>
    </section>

    <section v-if="title.keywords.length" :class="box">
      <h3 :class="heading">کلیدواژه‌ها</h3>
      <div class="flex flex-wrap gap-1.5">
        <span v-for="k in title.keywords" :key="k" class="rounded-md bg-slate-800 px-2 py-0.5">{{ k }}</span>
      </div>
    </section>

    <CollapsibleSection v-if="title.videos.length" title="ویدیوها" :count="title.videos.length">
      <ul class="space-y-1.5">
        <li v-for="v in title.videos" :key="v.key">
          <a :href="`https://www.youtube.com/watch?v=${v.key}`" target="_blank" rel="noopener noreferrer" class="block truncate" dir="ltr">
            ▶ {{ v.name }} ({{ v.type }})
          </a>
        </li>
      </ul>
    </CollapsibleSection>

    <CollapsibleSection v-if="gallery.length" title="تصاویر" :count="gallery.length">
      <div class="flex gap-2 overflow-x-auto">
        <img v-for="path in gallery" :key="path" :src="image('w300', path)" alt="" loading="lazy" decoding="async" crossorigin="anonymous" class="h-36 rounded-xl" />
      </div>
    </CollapsibleSection>

    <section v-if="title.extra?.reviews.length" :class="box">
      <h3 :class="heading">نقد کاربران TMDB</h3>
      <details v-for="r in title.extra.reviews" :key="r.url" class="border-t border-slate-800 py-2">
        <summary class="cursor-pointer font-bold">{{ r.author }}</summary>
        <p class="mt-2 whitespace-pre-line leading-relaxed" dir="auto">{{ r.content }}</p>
        <a :href="r.url" target="_blank" rel="noopener noreferrer" class="text-amber-400">متن کامل</a>
      </details>
    </section>

    <CollapsibleSection
      v-if="title.extra?.recommendations.length"
      title="فیلم و سریال‌های پیشنهادی"
      :count="title.extra.recommendations.length"
    >
      <div class="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
        <router-link
          v-for="r in title.extra.recommendations"
          :key="`${r.type}_${r.id}`"
          :to="`/title/${r.type}/${r.id}`"
          class="group min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40 transition hover:border-amber-500/40 hover:bg-slate-900"
        >
          <div class="relative aspect-[2/3] overflow-hidden">
            <PosterImage
              :src="r.posterPath ? image('w185', r.posterPath) : ''"
              :alt="r.title"
              :icon-size="28"
              sizes="(max-width: 640px) 30vw, 160px"
              class="transition duration-300 group-hover:scale-[1.03]"
            />
            <span class="absolute right-1.5 top-1.5 rounded-md bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold text-slate-300 backdrop-blur-sm">
              {{ r.type === 'movie' ? 'فیلم' : 'سریال' }}
            </span>
          </div>
          <p class="truncate px-2 py-1.5 text-[11px] font-bold text-slate-100 transition group-hover:text-amber-300" dir="auto" :title="r.title">
            {{ r.title }}
          </p>
        </router-link>
      </div>
    </CollapsibleSection>
  </div>
</template>
