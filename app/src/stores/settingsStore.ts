import { defineStore } from 'pinia';
import { ref } from 'vue';
import { ThemeService } from '../services/ThemeService.js';
import { DataRepository } from '../services/DataRepository.js';
import { readStoredProfile, writeStoredProfile } from '../services/ProfileStorage.js';
import { MetaData, UserProfile } from '../types/index.js';
import { RegionPolicy } from '../config/regions.js';

export const useSettingsStore = defineStore('settings', () => {
  const themeService = new ThemeService();
  const dataRepo = new DataRepository();

  const theme = ref<'system' | 'light' | 'dark'>(themeService.getCurrentTheme());
  const selectedRegion = ref<string>(RegionPolicy.normalize(localStorage.getItem('default_region')));
  const profile = ref<UserProfile>(readStoredProfile());
  const meta = ref<MetaData | null>(null);
  const loading = ref(false);

  function setTheme(newTheme: 'system' | 'light' | 'dark') {
    theme.value = newTheme;
    themeService.setTheme(newTheme);
  }

  function setRegion(region: string) {
    const safeRegion = RegionPolicy.normalize(region);
    selectedRegion.value = safeRegion;
    localStorage.setItem('default_region', safeRegion);
  }

  function saveProfileName(name: string) {
    profile.value = writeStoredProfile({ name });
  }

  function reloadProfile() {
    profile.value = readStoredProfile();
  }

  async function loadMeta() {
    loading.value = true;
    try {
      meta.value = await dataRepo.getMeta();
    } finally {
      loading.value = false;
    }
  }

  const clearingCache = ref(false);

  // Workbox's precache holds the app shell (HTML/JS/CSS/fonts) and is the only
  // thing that makes the installed PWA work offline. Deleting it would leave
  // the app online-only until the next service-worker install, so it is kept
  // while every runtime cache (posters, thumbnails, catalog data) is dropped.
  const PRECACHE_PREFIX = 'workbox-precache';

  /**
   * Drops the runtime caches (posters, YouTube thumbnails, catalog data) and
   * reloads the app so the next load fetches everything fresh.
   *
   * User settings (theme, region, profile, filters) live in localStorage and
   * are intentionally kept; only cached assets/data are removed.
   *
   * Returns `false` when the browser is offline, because the reload would just
   * fail and the user would think the button did nothing.
   */
  async function clearCache(): Promise<boolean> {
    if (clearingCache.value) return false;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return false;
    }

    clearingCache.value = true;

    // Cache API calls have been known to hang when an entry is locked by an
    // in-flight request. A reload must still happen, otherwise the button looks
    // dead, so a fallback reload is armed before any awaiting starts.
    const fallbackReload = setTimeout(() => window.location.reload(), 4_000);

    try {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => !key.startsWith(PRECACHE_PREFIX))
            .map(async (key) => {
              try {
                await caches.delete(key);
              } catch {
                // One stubborn cache must not stop the rest from being cleared.
              }
            })
        );
      }

      // Tell the next page load that the wipe really happened, so the settings
      // screen can confirm it instead of looking unchanged after the reload.
      try {
        sessionStorage.setItem('cache-cleared-at', String(Date.now()));
      } catch {
        // Private mode may block sessionStorage; the reload still happens.
      }
    } finally {
      // Never leave the user staring at an unchanged screen: reload even if a
      // cache delete failed, and keep the button disabled while the page goes.
      clearTimeout(fallbackReload);
      window.location.reload();
    }

    return true;
  }

  return {
    theme,
    selectedRegion,
    profile,
    meta,
    loading,
    clearingCache,
    setTheme,
    setRegion,
    saveProfileName,
    reloadProfile,
    loadMeta,
    clearCache
  };
});
