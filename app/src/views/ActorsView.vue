<script setup lang="ts">
import PeopleExplorer from '../components/people/PeopleExplorer.vue';
import SvgIcon from '../components/common/SvgIcon.vue';
import { usePageMeta } from '../services/SeoMeta.js';

usePageMeta(() => ({
  title: 'بازیگران و عوامل فیلم و سریال | جستجو و فیلتر',
  description:
    'فهرست بازیگران، کارگردانان و عوامل فیلم‌ها و سریال‌های تقویم اکران؛ جستجو و فیلتر بر اساس نام، نقش، نوع اثر، ژانر و میانگین امتیاز.',
  canonicalPath: '/actors/',
  robots: 'index'
}));
</script>

<template>
  <div class="space-y-6">
    <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5">
      <div class="flex items-start gap-3">
        <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400">
          <SvgIcon name="user" size="22" />
        </span>
        <div class="min-w-0">
          <h1 class="text-lg font-bold text-slate-100">بازیگران و عوامل</h1>
          <p class="mt-1 text-xs leading-6 text-slate-400">
            فهرست بازیگران و عوامل فیلم‌ها و سریال‌های تقویم اکران. با نام، نقش، نوع اثر، ژانر و امتیاز جستجو و
            فیلتر کنید و برای دیدن جزئیات و فیلم‌شناسی هر شخص روی او بزنید.
          </p>
        </div>
      </div>
    </div>

    <PeopleExplorer />
  </div>
</template>
