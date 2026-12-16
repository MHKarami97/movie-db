<script setup lang="ts">
import { useRoute } from 'vue-router';
import SvgIcon from './SvgIcon.vue';

const route = useRoute();

const navItems = [
  { name: 'تقویم', path: '/', icon: 'calendar' },
  { name: 'جستجو', path: '/search/', icon: 'search' },
  { name: 'لیست‌ها', path: '/lists/', icon: 'bookmark' },
  { name: 'نظرسنجی', path: '/poll/', icon: 'star' },
  { name: 'گزارش', path: '/report/', icon: 'eye' },
  { name: 'تحلیل', path: '/analysis/', icon: 'analysis' }
];

function isActive(path: string): boolean {
  return path === '/' ? route.path === '/' : route.path.startsWith(path);
}
</script>

<template>
  <nav
    class="fixed inset-x-3 z-40 md:hidden"
    style="bottom: calc(0.75rem + env(safe-area-inset-bottom, 0px));"
  >
    <div
      class="mobile-nav-glass grid grid-cols-6 gap-1 rounded-[26px] border border-slate-800/80 bg-slate-900/60 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-2xl"
    >
      <router-link
        v-for="item in navItems"
        :key="item.path"
        :to="item.path"
        class="flex min-h-[52px] select-none flex-col items-center justify-center gap-1 rounded-[20px] py-2 transition-colors duration-200"
        :class="[
          isActive(item.path)
            ? 'bg-amber-400/10 font-semibold text-amber-300'
            : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
        ]"
      >
        <SvgIcon :name="item.icon" size="20" />
        <span class="text-[10px] leading-none">{{ item.name }}</span>
      </router-link>
    </div>
  </nav>
</template>
