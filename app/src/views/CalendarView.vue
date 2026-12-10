<script setup lang="ts">
import { onMounted } from 'vue';
import { useCalendarStore } from '../stores/calendarStore.js';
import MonthNavigation from '../components/calendar/MonthNavigation.vue';
import CalendarGrid from '../components/calendar/CalendarGrid.vue';
import MobileMonthGrid from '../components/calendar/MobileMonthGrid.vue';
import AgendaList from '../components/calendar/AgendaList.vue';
import MonthItemsList from '../components/calendar/MonthItemsList.vue';
import SvgIcon from '../components/common/SvgIcon.vue';

const calendarStore = useCalendarStore();

onMounted(() => {
  calendarStore.loadMonthData();
});
</script>

<template>
  <div class="space-y-6">
    <MonthNavigation />
    <MobileMonthGrid />
    <CalendarGrid />
    <AgendaList />

    <!-- Visual divider: "selected day" and "whole month" are two separate sections. -->
    <div class="relative flex items-center gap-3 py-1" role="separator" aria-label="بخش همه عناوین ماه">
      <span class="h-px flex-1 bg-gradient-to-l from-transparent via-slate-700 to-transparent"></span>
      <span
        class="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-[10px] font-bold text-slate-400"
      >
        <SvgIcon name="calendar" size="11" class-name="text-amber-400" />
        <span>همه عناوین این ماه</span>
      </span>
      <span class="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700 to-transparent"></span>
    </div>

    <MonthItemsList />
  </div>
</template>
