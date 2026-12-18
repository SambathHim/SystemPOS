<script setup>
import { currentLocale, setLocale, toggleLocale } from '@/utils/i18n'

const props = defineProps({
  variant: {
    type: String,
    default: 'pill' // 'pill' | 'compact' | 'button'
  }
})
</script>

<template>
  <!-- Segmented Pill Variant (Sidebar & Settings) -->
  <div v-if="variant === 'pill'" class="inline-flex rounded-xl bg-gray-900 p-0.5 border border-white/10 shadow-inner">
    <button type="button" @click="setLocale('km')" :class="[
      'px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all',
      currentLocale === 'km'
        ? 'bg-red-600 text-white shadow-sm shadow-red-600/30'
        : 'text-gray-400 hover:text-white'
    ]" title="ភាសាខ្មែរ & ប្រាក់រៀល (៛)">
      <span class="text-sm">🇰🇭</span>
    </button>

    <button type="button" @click="setLocale('en')" :class="[
      'px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all',
      currentLocale === 'en'
        ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
        : 'text-gray-400 hover:text-white'
    ]" title="English & US Dollar ($)">
      <span class="text-sm">🇺🇸</span>
    </button>
  </div>

  <!-- Compact Icon/Button Variant (Navbar & Header) -->
  <button v-else-if="variant === 'compact'" type="button" @click="toggleLocale"
    class="px-2.5 py-1 rounded-xl bg-gray-900 border border-white/10 text-xs font-semibold flex items-center gap-1.5 text-white hover:bg-gray-700 transition shadow-sm"
    :title="currentLocale === 'km' ? 'ប្តូរទៅជាភាសាអង់គ្លេស (Switch to English)' : 'ប្តូរទៅជាភាសាខ្មែរ (Switch to Khmer)'">
    <span class="font-bold text-[11px]">{{ currentLocale === 'km' ? 'ខ្មែរ (៛)' : 'EN ($)' }}</span>
    <span class="text-[10px] text-gray-400">⇄</span>
  </button>

  <!-- Default Button Variant -->
  <button v-else type="button" @click="toggleLocale"
    class="px-3 py-1.5 rounded-xl border border-white/10 text-xs font-semibold flex items-center gap-2 transition"
    :class="currentLocale === 'km'
      ? 'bg-red-500/15 border-red-500/30 text-red-300 hover:bg-red-500/25'
      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'">
    <span class="text-sm">{{ currentLocale === 'km' ? '🇰🇭' : '🇺🇸' }}</span>
    <span>{{ currentLocale === 'km' ? 'ភាសាខ្មែរ (៛)' : 'English ($)' }}</span>
    <span class="text-[10px] opacity-60">⇄</span>
  </button>
</template>
