<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useListStore } from '../../stores/listStore.js';
import { usePollStore } from '../../stores/pollStore.js';
import { TitleDetail } from '../../types/index.js';
import { trailerPagePath } from '../../services/TrailerCatalog.js';
import ShareButton from '../common/ShareButton.vue';
import SvgIcon from '../common/SvgIcon.vue';

const props = defineProps<{ title: TitleDetail; trailerKey?: string }>();
defineEmits<{ (e: 'add-to-list'): void; (e: 'review'): void }>();

const listStore = useListStore();
const pollStore = usePollStore();

const name = computed(() => props.title.title || props.title.originalTitle);
const trailerPath = computed(() =>
  props.trailerKey ? trailerPagePath(props.title.type, props.title.id, props.trailerKey) : ''
);
const isFavorite = computed(() => listStore.isFavorite(props.title.type, props.title.id));
const hasReview = computed(() => Boolean(pollStore.getEntry(props.title.type, props.title.id)));

const action =
  'inline-flex h-11 w-full min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-xs font-bold text-slate-200 transition hover:bg-slate-800 md:w-auto md:px-4';

onMounted(() => Promise.all([pollStore.ensureLoaded(), listStore.loadAll()]));
</script>

<template>
  <div class="grid w-full grid-cols-2 gap-2 pt-2 md:flex md:flex-wrap">
    <router-link v-if="trailerKey && trailerPath" :to="trailerPath" :class="action" class="col-span-2">
      <SvgIcon name="play" size="16" class-name="text-rose-400" />
      <span>مشاهده تریلر</span>
    </router-link>

    <button type="button" :class="action" :aria-pressed="hasReview" @click="$emit('review')">
      <SvgIcon name="star" size="16" :class-name="hasReview ? 'text-amber-400 fill-amber-400' : 'text-amber-400'" />
      <span>{{ hasReview ? 'ویرایش نظر' : 'ثبت نظر' }}</span>
    </button>

    <button type="button" :class="action" :aria-pressed="isFavorite"
      @click="listStore.toggleFavorite(title.type, title.id, name, title.posterPath)">
      <SvgIcon name="heart" size="16" :class-name="isFavorite ? 'text-rose-400 fill-rose-400' : 'text-rose-400'" />
      <span>{{ isFavorite ? 'نشان‌شده' : 'علاقه‌مندی' }}</span>
    </button>

    <button type="button" :class="action" @click="$emit('add-to-list')">
      <SvgIcon name="bookmark" size="16" class-name="text-cyan-400" />
      <span>افزودن به لیست</span>
    </button>

    <ShareButton :type="title.type" :id="title.id" :title="name" :class="action" />
  </div>
</template>
