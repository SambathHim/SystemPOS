<script setup>
import { currentTheme, isDark, toggleTheme, setTheme } from '@/utils/theme'
import { currentLocale } from '@/utils/i18n'

const props = defineProps({
  variant: {
    type: String,
    default: 'icon'
  },
  showLabel: {
    type: Boolean,
    default: false
  }
})
</script>

<template>
  <button
    v-if="variant === 'icon'"
    type="button"
    @click="toggleTheme"
    :title="isDark ? (currentLocale === 'km' ? 'ប្តូរទៅផ្ទៃភ្លឺ' : 'Switch to Light Mode') : (currentLocale === 'km' ? 'ប្តូរទៅផ្ទៃងងឹត' : 'Switch to Dark Mode')"
    class="relative p-2 rounded-xl transition duration-200 flex items-center gap-2 group text-gray-400 hover:text-white dark:text-gray-400 dark:hover:text-white hover:bg-white/10 dark:hover:bg-white/10 light:text-slate-600 light:hover:text-slate-900 light:hover:bg-slate-100 border border-transparent hover:border-white/10"
    :class="[
      isDark 
        ? 'hover:bg-amber-500/10 hover:text-amber-300' 
        : 'hover:bg-emerald-500/10 hover:text-emerald-600'
    ]"
  >
    <svg
      v-if="isDark"
      class="h-5 w-5 text-amber-400 transition-transform duration-300 group-hover:rotate-45"
      fill="none"
      viewBox="0 0 24 24"
      stroke-width="2"
      stroke="currentColor"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z"
      />
    </svg>

    <svg
      v-else
      class="h-5 w-5 text-emerald-600 transition-transform duration-300 group-hover:-rotate-12"
      fill="none"
      viewBox="0 0 24 24"
      stroke-width="2"
      stroke="currentColor"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z"
      />
    </svg>

    <span v-if="showLabel" class="text-xs font-semibold select-none">
      {{ isDark ? (currentLocale === 'km' ? 'ផ្ទៃភ្លឺ' : 'Light Mode') : (currentLocale === 'km' ? 'ផ្ទៃងងឹត' : 'Dark Mode') }}
    </span>
  </button>

  <div
    v-else-if="variant === 'pill'"
    class="inline-flex items-center p-1 rounded-xl bg-gray-900/80 dark:bg-gray-900/80 border border-white/10 shadow-inner select-none transition"
    :class="!isDark ? 'bg-slate-200/90 border-slate-300' : ''"
  >
    <button
      type="button"
      @click="setTheme('light')"
      class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition duration-150"
      :class="[
        !isDark 
          ? 'bg-white text-slate-900 shadow-sm font-semibold' 
          : 'text-gray-400 hover:text-white'
      ]"
    >
      <svg class="h-3.5 w-3.5 text-amber-500" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round"
          d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
      </svg>
      <span>{{ currentLocale === 'km' ? 'ភ្លឺ' : 'Light' }}</span>
    </button>

    <button
      type="button"
      @click="setTheme('dark')"
      class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition duration-150"
      :class="[
        isDark 
          ? 'bg-emerald-600 text-white shadow-sm font-semibold' 
          : 'text-slate-600 hover:text-slate-900'
      ]"
    >
      <svg class="h-3.5 w-3.5 text-emerald-200" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round"
          d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
      </svg>
      <span>{{ currentLocale === 'km' ? 'ងងឹត' : 'Dark' }}</span>
    </button>
  </div>

  <div v-else-if="variant === 'card'" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
    <button
      type="button"
      @click="setTheme('light')"
      class="p-4 rounded-2xl border text-left transition flex items-start gap-3.5"
      :class="[
        !isDark
          ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/20 shadow-md'
          : 'bg-gray-800/60 border-white/10 hover:border-white/20'
      ]"
    >
      <div class="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center justify-center shrink-0">
        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round"
            d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
        </svg>
      </div>
      <div class="flex-1">
        <div class="flex items-center justify-between">
          <h4 class="text-sm font-bold" :class="!isDark ? 'text-slate-900' : 'text-white'">{{ currentLocale === 'km' ? 'ផ្ទៃពណ៌ភ្លឺ (Light)' : 'Light Mode' }}</h4>
          <span v-if="!isDark" class="h-2 w-2 rounded-full bg-emerald-600"></span>
        </div>
        <p class="text-xs mt-1" :class="!isDark ? 'text-slate-600' : 'text-gray-400'">
          {{ currentLocale === 'km' ? 'ផ្ទៃពណ៌ភ្លឺងាយស្រួលមើលក្នុងបរិយាកាសពន្លឺថ្ងៃ និងអក្សរច្បាស់។' : 'Crisp high-contrast daylight theme with bright cards and clean typography.' }}
        </p>
      </div>
    </button>

    <button
      type="button"
      @click="setTheme('dark')"
      class="p-4 rounded-2xl border text-left transition flex items-start gap-3.5"
      :class="[
        isDark
          ? 'bg-emerald-600/15 border-emerald-500 ring-2 ring-emerald-500/20 shadow-md'
          : 'bg-white border-slate-200 hover:border-slate-300'
      ]"
    >
      <div class="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round"
            d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
        </svg>
      </div>
      <div class="flex-1">
        <div class="flex items-center justify-between">
          <h4 class="text-sm font-bold" :class="isDark ? 'text-white' : 'text-slate-900'">{{ currentLocale === 'km' ? 'ផ្ទៃពណ៌ងងឹត (Dark)' : 'Dark Mode' }}</h4>
          <span v-if="isDark" class="h-2 w-2 rounded-full bg-emerald-500"></span>
        </div>
        <p class="text-xs mt-1" :class="isDark ? 'text-gray-400' : 'text-slate-600'">
          {{ currentLocale === 'km' ? 'ផ្ទៃពណ៌ងងឹតជួយកាត់បន្ថយភាពនឿយហត់ភ្នែក និងស័ក្តិសមពេលយប់។' : 'Relaxed dark interface for low-light environments, reducing eye fatigue during long shifts.' }}
        </p>
      </div>
    </button>
  </div>
</template>
