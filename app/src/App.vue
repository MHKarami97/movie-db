<script setup lang="ts">
import AppHeader from './components/common/AppHeader.vue';
import MobileNav from './components/common/MobileNav.vue';
</script>

<template>
  <div class="min-h-screen flex flex-col bg-slate-950 text-slate-100 font-sans selection:bg-amber-500/20 selection:text-amber-300">
    <!-- Top Navigation Header -->
    <AppHeader />

    <!-- Main Views Container -->
    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>

    <!-- Footer for Desktop -->
    <footer class="hidden md:block border-t border-slate-900 bg-slate-950/60 py-6 text-center text-xs text-slate-500">
      <div class="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>تقویم سینما و سریال | تاریخ اکران و پخش آنلاین</span>
        <a
          href="https://mhkarami97.ir"
          target="_blank"
          rel="noopener noreferrer"
          class="font-mono text-xs hover:text-amber-400 transition"
        >
          mhkarami97.ir
        </a>
      </div>
    </footer>

    <!-- Bottom Navigation Bar for Mobile -->
    <MobileNav />
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
