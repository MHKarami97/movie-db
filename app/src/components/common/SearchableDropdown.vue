<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import SvgIcon from './SvgIcon.vue';
import { PersianUtils } from '../../services/PersianUtils.js';

interface DropdownOption {
  value: string | number | null;
  label: string;
  /** Muted text shown on the left of the row (e.g. a country code). */
  hint?: string;
  /** Extra words that should match the search without being displayed. */
  keywords?: string;
  /** Marks the no-filter row ("همه...") so it does not look like an active choice. */
  isDefault?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null;
    options: DropdownOption[];
    id?: string;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: string;
    ariaLabel?: string;
    disabled?: boolean;
    fullWidth?: boolean;
    /** When false the menu closes (e.g. its parent drawer was closed). */
    active?: boolean;
    /** Smaller trigger, used in toolbars. */
    compact?: boolean;
  }>(),
  {
    active: true,
    placeholder: 'انتخاب کنید',
    searchPlaceholder: 'جستجو...',
    emptyText: 'موردی با این عبارت پیدا نشد',
    ariaLabel: '',
    disabled: false,
    fullWidth: true,
    compact: false
  }
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number | null): void;
}>();

let uid = 0;

const open = ref(false);
const search = ref('');
const activeIndex = ref(0);
const triggerRef = ref<HTMLElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const menuStyle = ref<Record<string, string>>({});
const panelId = `dropdown-panel-${++uid}`;

/** Treat Persian/Arabic digits and letter variants the same while typing. */
function normalize(text: string): string {
  return PersianUtils.normalizePersianText(PersianUtils.toEnglishDigits(text));
}

const selectedOption = computed(() => props.options.find((o) => o.value === props.modelValue));

/** The "all/none" row should not be styled as an active filter selection. */
const selectedIsDefault = computed(() => Boolean(selectedOption.value?.isDefault));

const filteredOptions = computed<DropdownOption[]>(() => {
  const query = normalize(search.value);
  if (!query) return props.options;
  return props.options.filter((option) =>
    normalize(`${option.label} ${option.hint ?? ''} ${option.keywords ?? ''}`).includes(query)
  );
});

function optionKey(option: DropdownOption): string {
  return `${String(option.value)}::${option.label}`;
}

function updatePosition(): void {
  const trigger = triggerRef.value;
  if (!trigger) return;

  const rect = trigger.getBoundingClientRect();
  const width = Math.max(rect.width, 230);
  const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
  const spaceBelow = window.innerHeight - rect.bottom;
  const openUp = spaceBelow < 260 && rect.top > spaceBelow;

  if (openUp) {
    menuStyle.value = {
      left: `${left}px`,
      width: `${width}px`,
      bottom: `${window.innerHeight - rect.top + 6}px`,
      top: 'auto'
    };
  } else {
    menuStyle.value = {
      left: `${left}px`,
      width: `${width}px`,
      top: `${rect.bottom + 6}px`,
      bottom: 'auto'
    };
  }
}

function scrollActiveIntoView(): void {
  const panel = panelRef.value;
  if (!panel) return;
  const node = panel.querySelector<HTMLElement>('[data-active="true"]');
  node?.scrollIntoView({ block: 'nearest' });
}

async function openMenu(): Promise<void> {
  if (props.disabled || open.value) return;
  open.value = true;
  search.value = '';

  await nextTick();
  // Set after nextTick: clearing the search resets the highlight to the first row.
  const index = props.options.findIndex((o) => o.value === props.modelValue);
  activeIndex.value = index >= 0 ? index : 0;

  updatePosition();
  searchInputRef.value?.focus();
  scrollActiveIntoView();
}

function closeMenu(restoreFocus = false): void {
  if (!open.value) return;
  open.value = false;
  if (restoreFocus) triggerRef.value?.focus();
}

function toggleMenu(): void {
  if (open.value) closeMenu();
  else openMenu();
}

function selectOption(option: DropdownOption): void {
  emit('update:modelValue', option.value);
  closeMenu(true);
}

function moveActive(delta: number): void {
  if (filteredOptions.value.length === 0) return;
  const count = filteredOptions.value.length;
  activeIndex.value = (activeIndex.value + delta + count) % count;
  nextTick(scrollActiveIntoView);
}

function handleSearchKeydown(event: KeyboardEvent): void {
  // The drawer also listens for Escape; keep that from closing the whole panel.
  event.stopPropagation();

  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault();
      moveActive(1);
      break;
    case 'ArrowUp':
      event.preventDefault();
      moveActive(-1);
      break;
    case 'Enter': {
      event.preventDefault();
      const option = filteredOptions.value[activeIndex.value];
      if (option) selectOption(option);
      break;
    }
    case 'Escape':
      event.preventDefault();
      closeMenu(true);
      break;
    case 'Tab':
      closeMenu();
      break;
  }
}

function handleTriggerKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    event.stopPropagation();
    openMenu();
  }
}

function handleDocumentPointerDown(event: PointerEvent): void {
  const target = event.target as Node | null;
  if (!target) return;
  if (triggerRef.value?.contains(target) || panelRef.value?.contains(target)) return;
  closeMenu();
}

function handleReposition(): void {
  if (open.value) updatePosition();
}

watch(search, () => {
  activeIndex.value = 0;
  nextTick(scrollActiveIntoView);
});

watch(open, (isOpen) => {
  if (isOpen) {
    document.addEventListener('pointerdown', handleDocumentPointerDown, true);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
  } else {
    document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
    window.removeEventListener('scroll', handleReposition, true);
    window.removeEventListener('resize', handleReposition);
  }
});

// The menu is teleported to <body>, so it must close with its parent drawer.
watch(
  () => props.active,
  (active) => {
    if (!active) closeMenu();
  }
);

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  window.removeEventListener('scroll', handleReposition, true);
  window.removeEventListener('resize', handleReposition);
});
</script>

<template>
  <div class="relative" :class="fullWidth ? 'w-full' : 'inline-block'">
    <button
      ref="triggerRef"
      :id="id"
      type="button"
      role="combobox"
      :aria-label="ariaLabel || undefined"
      :aria-expanded="open"
      :aria-controls="panelId"
      :disabled="disabled"
      @click="toggleMenu"
      @keydown="handleTriggerKeydown"
      class="group flex items-center justify-between gap-2 rounded-xl border text-right transition disabled:cursor-not-allowed disabled:opacity-50"
      :class="[
        fullWidth ? 'w-full' : '',
        compact ? 'px-2.5 py-2 text-[11px]' : 'px-3 py-2.5 text-xs',
        open
          ? 'border-amber-500/60 bg-slate-900 shadow-[0_0_0_2px_rgba(245,158,11,0.15)]'
          : 'border-slate-800 bg-slate-950 hover:border-slate-700',
        selectedOption && !selectedIsDefault ? 'font-semibold text-slate-100' : 'font-medium text-slate-400'
      ]"
    >
      <span class="min-w-0 truncate">
        {{ selectedOption ? selectedOption.label : placeholder }}
      </span>
      <span class="flex shrink-0 items-center gap-1.5">
        <SvgIcon
          name="chevron-down"
          :size="compact ? 12 : 14"
          class-name="text-slate-500 transition-transform duration-200"
          :class="open ? 'rotate-180 text-amber-400' : 'group-hover:text-slate-300'"
        />
      </span>
    </button>

    <Teleport to="body">
      <Transition name="ss-pop">
        <div
          v-if="open"
          :id="panelId"
          ref="panelRef"
          class="fixed z-[80] overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl shadow-black/50 ring-1 ring-black/20"
          :style="menuStyle"
          role="listbox"
        >
          <!-- Search box -->
          <div class="border-b border-slate-800 p-2">
            <div class="relative">
              <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">
                <SvgIcon name="search" size="14" />
              </span>
              <input
                ref="searchInputRef"
                v-model="search"
                type="text"
                :placeholder="searchPlaceholder"
                autocomplete="off"
                spellcheck="false"
                class="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pr-9 pl-8 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500/60 focus:outline-none"
                aria-autocomplete="list"
                :aria-controls="panelId"
                @keydown="handleSearchKeydown"
              />
              <button
                v-if="search"
                type="button"
                class="absolute left-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-500 transition hover:text-slate-200"
                aria-label="پاک کردن جستجو"
                @click="search = ''; searchInputRef?.focus()"
              >
                <SvgIcon name="close" size="13" />
              </button>
            </div>
          </div>

          <!-- Options -->
          <div class="max-h-64 overflow-y-auto p-1.5">
            <button
              v-for="(option, index) in filteredOptions"
              :key="optionKey(option)"
              type="button"
              role="option"
              :data-active="index === activeIndex"
              :aria-selected="option.value === modelValue"
              @mouseenter="activeIndex = index"
              @click="selectOption(option)"
              class="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-right text-xs transition"
              :class="[
                index === activeIndex ? 'bg-amber-500/15 text-amber-200' : 'text-slate-300 hover:bg-slate-800/70',
                option.value === modelValue ? 'font-bold' : 'font-medium'
              ]"
            >
              <span class="min-w-0 truncate">{{ option.label }}</span>
              <span class="flex shrink-0 items-center gap-2">
                <span v-if="option.hint" class="text-[10px] text-slate-500">{{ option.hint }}</span>
                <SvgIcon v-if="option.value === modelValue" name="check" size="13" class-name="text-amber-400" />
              </span>
            </button>

            <div v-if="filteredOptions.length === 0" class="px-3 py-5 text-center text-[11px] text-slate-500">
              {{ emptyText }}
            </div>
          </div>

          <div class="flex items-center justify-between border-t border-slate-800 px-3 py-1.5 text-[10px] text-slate-500">
            <span>{{ PersianUtils.toPersianDigits(filteredOptions.length) }} گزینه</span>
            <span>↑ ↓ حرکت · Enter انتخاب</span>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.ss-pop-enter-active,
.ss-pop-leave-active {
  transition: opacity 0.12s ease, transform 0.12s ease;
}
.ss-pop-enter-from,
.ss-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}
</style>
