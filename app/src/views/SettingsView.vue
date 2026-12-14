<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useSettingsStore } from '../stores/settingsStore.js';
import { useListStore } from '../stores/listStore.js';
import { usePollStore } from '../stores/pollStore.js';
import { SUPPORTED_REGIONS } from '../config/regions.js';
import { JalaliDateService } from '../services/JalaliDateService.js';
import { PersianUtils } from '../services/PersianUtils.js';
import { BackupService } from '../services/BackupService.js';
import SvgIcon from '../components/common/SvgIcon.vue';

const settingsStore = useSettingsStore();
const dateService = new JalaliDateService();
const cacheMessage = ref<{ ok: boolean; text: string } | null>(null);

// Baked into the bundle at build time by vite.config.ts, so it always matches
// the exact build the user is running (even when the PWA is offline).
const appVersion = __APP_VERSION__;
const appVersionLabel = PersianUtils.toPersianDigits(appVersion);

onMounted(() => {
  settingsStore.loadMeta();

  // The clear-cache action reloads the page, so its confirmation has to be
  // read back from sessionStorage or the screen would look untouched. The data
  // tab is reopened because that is where the button (and the message) lives.
  try {
    if (sessionStorage.getItem('cache-cleared-at')) {
      sessionStorage.removeItem('cache-cleared-at');
      activeTab.value = 'data';
      cacheMessage.value = { ok: true, text: 'کش تصاویر و داده‌ها پاک شد و برنامه از نو بارگذاری شد.' };
    }
  } catch {
    // sessionStorage can be blocked; there is simply no confirmation to show.
  }
});

const listStore = useListStore();
const pollStore = usePollStore();
const backupService = new BackupService();
const fileInput = ref<HTMLInputElement | null>(null);
const backupMessage = ref<{ ok: boolean; text: string } | null>(null);

const profileName = ref(settingsStore.profile.name);
const profileMessage = ref<string | null>(null);

watch(
  () => settingsStore.profile.name,
  (name) => {
    profileName.value = name;
  }
);

function handleSaveProfile(): void {
  settingsStore.saveProfileName(profileName.value);
  profileName.value = settingsStore.profile.name;
  profileMessage.value = settingsStore.profile.name
    ? 'نام شما ذخیره شد.'
    : 'نام خالی شد.';
}

type SettingsTab = 'general' | 'profile' | 'data' | 'about';

const activeTab = ref<SettingsTab>('profile');

const tabs: ReadonlyArray<{ key: SettingsTab; label: string; icon: string }> = [
  { key: 'profile', label: 'پروفایل', icon: 'user' },
  { key: 'general', label: 'عمومی', icon: 'settings' },
  { key: 'data', label: 'داده‌ها و پشتیبان', icon: 'download' },
  { key: 'about', label: 'درباره ما', icon: 'info' }
];

async function handleClearCache(): Promise<void> {
  cacheMessage.value = { ok: true, text: 'در حال پاکسازی کش…' };
  const cleared = await settingsStore.clearCache();
  if (!cleared) {
    cacheMessage.value = {
      ok: false,
      text: 'برای پاکسازی کش، اتصال اینترنت لازم است.'
    };
  }
}

async function handleExport(): Promise<void> {
  const json = await backupService.exportBackup();
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `moviedb-backup-${new Date().toISOString().split('T')[0]}.json`;
  link.click();
  URL.revokeObjectURL(url);
  backupMessage.value = { ok: true, text: 'فایل پشتیبان (لیست‌ها، نظرات و پروفایل) ساخته شد.' };
}

async function handleFileSelected(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  try {
    await backupService.importBackup(await file.text());
    await Promise.all([listStore.loadAll(), pollStore.loadAll()]);
    settingsStore.reloadProfile();
    backupMessage.value = { ok: true, text: 'پشتیبان با موفقیت بازیابی شد.' };
  } catch (err) {
    backupMessage.value = { ok: false, text: err instanceof Error ? err.message : 'خطا در بازیابی فایل.' };
  } finally {
    input.value = '';
  }
}
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-6">
    <div class="border-b border-slate-800 pb-4">
      <h2 class="text-xl font-black text-slate-100">تنظیمات</h2>
      <p class="text-xs text-slate-400 mt-1">پیکربندی ظاهر، پروفایل، منطقه پیش‌فرض، داده‌ها و آشنایی با سازنده</p>
    </div>

    <!-- Tabs -->
    <div
      role="tablist"
      aria-label="بخش‌های تنظیمات"
      class="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/60 p-1.5 sm:grid-cols-4"
    >
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        role="tab"
        :id="`settings-tab-${tab.key}`"
        :aria-selected="activeTab === tab.key"
        :aria-controls="`settings-panel-${tab.key}`"
        @click="activeTab = tab.key"
        class="flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[11px] font-bold transition sm:gap-2 sm:px-3 sm:text-xs"
        :class="
          activeTab === tab.key
            ? 'bg-amber-500 text-slate-950 shadow-sm'
            : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
        "
      >
        <SvgIcon :name="tab.icon" size="16" />
        <span class="truncate">{{ tab.label }}</span>
      </button>
    </div>

    <!-- General tab -->
    <div
      v-if="activeTab === 'general'"
      id="settings-panel-general"
      role="tabpanel"
      aria-labelledby="settings-tab-general"
      class="space-y-6"
    >
      <!-- Theme Setting -->
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-3">
        <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
          <SvgIcon name="sun" size="16" className="text-amber-400" />
          <span>پوسته و تم رنگی</span>
        </h3>

        <div class="grid grid-cols-3 gap-3">
          <button
            type="button"
            @click="settingsStore.setTheme('system')"
            class="flex flex-col items-center justify-center p-3.5 rounded-xl border text-xs font-semibold transition"
            :class="settingsStore.theme === 'system' ? 'border-amber-500 bg-amber-500/10 text-amber-300' : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'"
          >
            <SvgIcon name="settings" size="18" className="mb-1" />
            <span>هماهنگ با سیستم</span>
          </button>

          <button
            type="button"
            @click="settingsStore.setTheme('dark')"
            class="flex flex-col items-center justify-center p-3.5 rounded-xl border text-xs font-semibold transition"
            :class="settingsStore.theme === 'dark' ? 'border-amber-500 bg-amber-500/10 text-amber-300' : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'"
          >
            <SvgIcon name="moon" size="18" className="mb-1" />
            <span>تاریک (پیش‌فرض)</span>
          </button>

          <button
            type="button"
            @click="settingsStore.setTheme('light')"
            class="flex flex-col items-center justify-center p-3.5 rounded-xl border text-xs font-semibold transition"
            :class="settingsStore.theme === 'light' ? 'border-amber-500 bg-amber-500/10 text-amber-300' : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'"
          >
            <SvgIcon name="sun" size="18" className="mb-1" />
            <span>روشن</span>
          </button>
        </div>
      </div>

      <!-- Default Region -->
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-3">
        <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
          <SvgIcon name="globe" size="16" className="text-cyan-400" />
          <span>منطقه اکران و پلتفرم‌های پیش‌فرض</span>
        </h3>
        <p class="text-xs text-slate-400 leading-relaxed">
          تاریخ‌های اکران سینما و سرویس‌های استریم ابتدا بر اساس این منطقه نمایش داده می‌شوند.
        </p>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            v-for="r in SUPPORTED_REGIONS"
            :key="r.code"
            type="button"
            @click="settingsStore.setRegion(r.code)"
            class="flex items-center justify-between p-3 rounded-xl border text-xs font-semibold transition"
            :class="settingsStore.selectedRegion === r.code ? 'border-amber-500 bg-amber-500/10 text-amber-300' : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'"
          >
            <span>{{ r.label }} ({{ r.code }})</span>
            <SvgIcon v-if="settingsStore.selectedRegion === r.code" name="check" size="14" />
          </button>
        </div>
      </div>
    </div>

    <!-- Profile tab -->
    <div
      v-else-if="activeTab === 'profile'"
      id="settings-panel-profile"
      role="tabpanel"
      aria-labelledby="settings-tab-profile"
      class="space-y-6"
    >
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-4">
        <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
          <SvgIcon name="user" size="16" className="text-amber-400" />
          <span>پروفایل من</span>
        </h3>
        <p class="text-xs leading-relaxed text-slate-400">
          نام شما فقط روی همین دستگاه ذخیره می‌شود و همراه فایل پشتیبان قابل انتقال است.
          در صفحه «نظرسنجی» از این نام برای خوش‌آمدگویی استفاده می‌شود.
        </p>

        <div class="space-y-2">
          <label for="profile-name" class="block text-xs font-bold text-slate-300">نام نمایشی</label>
          <input
            id="profile-name"
            v-model="profileName"
            type="text"
            maxlength="60"
            autocomplete="name"
            placeholder="مثلاً محمد"
            class="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            @keydown.enter.prevent="handleSaveProfile"
          />
        </div>

        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p v-if="profileMessage" class="text-xs text-emerald-400" role="status">{{ profileMessage }}</p>
          <button
            type="button"
            @click="handleSaveProfile"
            class="shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-600"
          >
            ذخیره نام
          </button>
        </div>
      </div>
    </div>

    <!-- Data tab -->
    <div
      v-else-if="activeTab === 'data'"
      id="settings-panel-data"
      role="tabpanel"
      aria-labelledby="settings-tab-data"
      class="space-y-6"
    >
      <!-- App version -->
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-3">
        <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
          <SvgIcon name="info" size="16" className="text-cyan-400" />
          <span>نسخه برنامه</span>
        </h3>
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
          <span class="text-xs text-slate-400">نسخه‌ای که روی این دستگاه اجرا می‌شود</span>
          <span
            class="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-black text-amber-300"
            dir="ltr"
          >
            v{{ appVersion }}
          </span>
        </div>
        <p class="text-[11px] leading-6 text-slate-500">
          نسخه نمایش‌داده‌شده {{ appVersionLabel }} است و با هر انتشار جدید در GitHub به‌صورت خودکار یک شماره بالاتر می‌رود.
        </p>
      </div>

      <!-- Backup & Restore -->
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-3">
        <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
          <SvgIcon name="bookmark" size="16" className="text-amber-400" />
          <span>پشتیبان‌گیری و بازیابی داده‌های من</span>
        </h3>
        <p class="text-xs text-slate-400 leading-relaxed">علاقه‌مندی‌ها، لیست‌های شخصی، نظرات خصوصی، تحلیل‌های دیده‌شده و نام پروفایل را به‌صورت یک فایل JSON ذخیره یا بازیابی کنید.</p>

        <input ref="fileInput" type="file" accept=".json" class="hidden" @change="handleFileSelected" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            @click="handleExport"
            class="flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-800 bg-slate-950 text-slate-200 text-xs font-semibold hover:border-slate-700 transition"
          >
            <SvgIcon name="download" size="14" />
            <span>پشتیبان‌گیری (JSON)</span>
          </button>
          <button
            type="button"
            @click="fileInput?.click()"
            class="flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-800 bg-slate-950 text-slate-200 text-xs font-semibold hover:border-slate-700 transition"
          >
            <SvgIcon name="upload" size="14" />
            <span>بازیابی از فایل</span>
          </button>
        </div>
        <p v-if="backupMessage" class="text-xs" :class="backupMessage.ok ? 'text-emerald-400' : 'text-rose-400'" role="status">
          {{ backupMessage.text }}
        </p>
      </div>

      <!-- Data Freshness & Cache -->
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-4">
        <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
          <SvgIcon name="clock" size="16" className="text-emerald-400" />
          <span>وضعیت داده‌ها و کش محلی</span>
        </h3>

        <div v-if="settingsStore.meta" class="space-y-2 text-xs text-slate-300 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
          <div class="flex justify-between">
            <span class="text-slate-500">آخرین زمان همگام‌سازی کاتالوگ:</span>
            <span class="font-bold text-slate-200">
              {{ dateService.formatJalali(settingsStore.meta.generatedAt) }}
            </span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">تعداد کل عناوین ذخیره شده:</span>
            <span class="text-amber-400 font-bold">
              {{ PersianUtils.toPersianDigits(settingsStore.meta.counts.totalTitles) }} عنوان
            </span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">پنجره زمانی آرشیو:</span>
            <span class="text-slate-400">
              {{ settingsStore.meta.window.start }} تا {{ settingsStore.meta.window.end }}
            </span>
          </div>
        </div>

        <div class="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-xs text-slate-400">در صورت بروز مشکل در تصاویر یا داده‌ها، کش را پاک کنید. تنظیمات و لیست‌های شما حفظ می‌شوند.</p>
          <button
            type="button"
            :disabled="settingsStore.clearingCache"
            @click="handleClearCache()"
            class="shrink-0 px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-bold transition disabled:cursor-wait disabled:opacity-60"
          >
            {{ settingsStore.clearingCache ? 'در حال پاکسازی…' : 'پاکسازی کش تصاویر و داده‌ها' }}
          </button>
        </div>
        <p
          v-if="cacheMessage"
          class="text-xs"
          :class="cacheMessage.ok ? 'text-emerald-400' : 'text-rose-400'"
          role="status"
        >
          {{ cacheMessage.text }}
        </p>
      </div>
    </div>

    <!-- About tab -->
    <div
      v-else
      id="settings-panel-about"
      role="tabpanel"
      aria-labelledby="settings-tab-about"
      class="space-y-6"
    >
      <!-- Developer intro -->
      <div class="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
        <div class="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-amber-500/10 blur-3xl"></div>

        <div class="relative">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
              <SvgIcon name="calendar" size="30" />
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-lg font-black text-slate-100">محمد حسین کرمی</h3>
                <span class="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  سازنده این پروژه
                </span>
              </div>
              <p class="mt-1 text-xs text-slate-400">برنامه‌نویس ارشد نرم‌افزار و توسعه‌دهنده وب</p>
            </div>
          </div>

          <p class="mt-5 text-sm leading-7 text-slate-300">
            من محمد حسین کرمی هستم؛ برنامه‌نویس ارشد نرم‌افزار، این پروژه را با علاقه به سینما و برای دسترسی سریع و آسان فارسی‌زبانان به تاریخ اکران سینمایی، انتشار دیجیتال و پخش آنلاین فیلم‌ها و سریال‌ها ساخته‌ام.
          </p>

          <div class="mt-4 flex flex-wrap gap-1.5">
            <span
              v-for="tag in ['Film', 'Serial', 'Video', 'Movie']"
              :key="tag"
              class="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] font-semibold text-slate-400"
              dir="ltr"
            >
              {{ tag }}
            </span>
          </div>

          <div class="mt-5">
            <a
              href="https://mhkarami97.ir"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-600 sm:w-auto"
            >
              <SvgIcon name="globe" size="15" />
              <span>وب‌سایت من: mhkarami97.ir</span>
            </a>
          </div>
        </div>
      </div>

      <!-- About the app -->
      <div class="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-3">
        <h3 class="text-sm font-bold text-slate-100 flex items-center gap-2">
          <SvgIcon name="info" size="16" className="text-cyan-400" />
          <span>درباره برنامه</span>
        </h3>
        <p class="text-xs leading-7 text-slate-400">
          «تقویم سینما و سریال» یک وب‌اپلیکیشن فارسی و آفلاین‌پذیر برای مرور تاریخ اکران فیلم‌ها و سریال‌های روز دنیا بر اساس تقویم شمسی است. تقویم ماهانه، فیلترهای پیشرفته، لیست‌های شخصی و امکان نصب روی دستگاه، بخشی از امکانات این برنامه هستند.
        </p>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div class="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300">
            <SvgIcon name="calendar" size="14" className="text-amber-400" />
            <span>تقویم شمسی با تاریخ اکران و پخش</span>
          </div>
          <div class="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300">
            <SvgIcon name="filter" size="14" className="text-amber-400" />
            <span>فیلتر ژانر، منطقه، پلتفرم و تریلر</span>
          </div>
          <div class="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300">
            <SvgIcon name="bookmark" size="14" className="text-amber-400" />
            <span>لیست علاقه‌مندی‌ها و لیست‌های شخصی</span>
          </div>
          <div class="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300">
            <SvgIcon name="download" size="14" className="text-amber-400" />
            <span>نصب به‌عنوان اپلیکیشن و استفاده آفلاین</span>
          </div>
          <div class="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300">
            <SvgIcon name="analysis" size="14" className="text-amber-400" />
            <span>آرشیو تحلیل‌های یوتیوب با علامت دیده‌شده و امتیاز</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
