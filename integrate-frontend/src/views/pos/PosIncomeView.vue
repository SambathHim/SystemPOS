<script setup>
import { ref, computed } from 'vue'
import { posState, posService } from '@/utils/posStorage'
import { downloadCsvFile } from '@/utils/csvExport'
import { t, currentLocale, viewingCurrency, toggleViewingCurrency, formatCurrency } from '@/utils/i18n'
import LanguageToggle from '@/components/LanguageToggle.vue'

// Timeframe selection
const selectedTimeframe = ref('1month')

const timeframes = computed(() => [
  { id: 'today', label: t('income.timeframe1Day') },
  { id: '1month', label: t('income.timeframe1Month') },
  { id: '3months', label: t('income.timeframe3Months') },
  { id: '6months', label: t('income.timeframe6Months') },
  { id: '1year', label: t('income.timeframe1Year') },
  { id: 'all', label: t('income.timeframeAll') }
])

// Explicitly track exchangeRate and viewing currency so changes immediately recompute
const activeExchangeRate = computed(() => parseFloat(posState.settings?.khrExchangeRate) || 4100)

// Calculations for selected timeframe - normalized base USD stats with instant dual currency conversion
const incomeData = computed(() => {
  void viewingCurrency.value
  void activeExchangeRate.value
  return posService.calculateIncome(selectedTimeframe.value)
})

// Peak daily/monthly value so timeline bars scale properly
const maxTimelineValue = computed(() => {
  if (!incomeData.value.timeline?.length) return 1
  return Math.max(
    1,
    ...incomeData.value.timeline.map(p => Math.max(p.revenue || 0, Math.abs(p.income || 0)))
  )
})

function formatPrice(valUSD) {
  return formatCurrency(valUSD, viewingCurrency.value)
}

function formatAltPrice(valUSD) {
  const alt = viewingCurrency.value === 'KHR' ? 'USD' : 'KHR'
  return formatCurrency(valUSD, alt)
}

function getBarHeight(val) {
  const pct = (Math.max(0, Number(val) || 0) / maxTimelineValue.value) * 100
  return `${Math.min(100, Math.max(6, pct))}%`
}

function printIncomeReport() {
  window.print()
}

function exportIncomeCsv() {
  const headers = ['Product', 'Category', 'Units Sold', 'Unit Price (USD)', 'Unit Cost (USD)', 'Unit Profit (USD)', 'Revenue (USD)', 'Cost (USD)', 'Profit (USD)', 'Margin (%)']
  const rows = (incomeData.value.topProducts || []).map(p => [
    p.name || '',
    p.category || 'General',
    p.unitsSold || 0,
    Number(p.unitPrice || 0).toFixed(2),
    Number(p.unitCost || 0).toFixed(2),
    Number(p.unitProfit || 0).toFixed(2),
    Number(p.revenue || 0).toFixed(2),
    Number(p.cost || 0).toFixed(2),
    Number(p.profit || 0).toFixed(2),
    Number(p.margin || 0).toFixed(1)
  ])
  rows.push([
    'TOTAL',
    selectedTimeframe.value,
    incomeData.value.totalOrdersCount || 0,
    '',
    '',
    '',
    Number(incomeData.value.totalRevenue || 0).toFixed(2),
    Number(incomeData.value.totalCost || 0).toFixed(2),
    Number(incomeData.value.totalIncome || 0).toFixed(2),
    Number(incomeData.value.profitMargin || 0).toFixed(1)
  ])
  const dateTag = new Date().toISOString().slice(0, 10)
  downloadCsvFile(`income-report-${selectedTimeframe.value}-${dateTag}.csv`, headers, rows)
}
</script>

<template>
  <div class="min-h-screen bg-gray-800 p-4 sm:p-6 space-y-6 text-white">

    <!-- Header & Action Bar -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-2xl font-bold tracking-tight text-white">{{ t('income.title') }}</h1>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            {{ currentLocale === 'km' ? 'សិទ្ធិម្ចាស់ហាង' : 'Owner Analytics' }}
          </span>
        </div>
        <p class="text-xs text-gray-400 mt-1">
          {{ currentLocale === 'km' ? 'របាយការណ៍ហិរញ្ញវត្ថុជាក់ស្តែង: ចំណូលលក់ − ថ្លៃដើមទំនិញ = ប្រាក់ចំណេញសុទ្ធ' : 'Real-time financial statement: Revenue − Wholesale Cost = Net Income' }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <!-- Viewing Currency Pill (USD / KHR toggle) -->
        <button type="button" @click="toggleViewingCurrency"
          class="px-2.5 py-1.5 rounded-xl border border-white/10 text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
          :class="viewingCurrency === 'KHR' ? 'bg-red-500/20 text-red-300 border-red-500/30' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'"
          :title="`Click to switch viewing currency (Currently: ${viewingCurrency})`">
          <span class="text-gray-400 font-normal">{{ currentLocale === 'km' ? 'រូបិយប័ណ្ណបង្ហាញ' : 'Currency' }}:</span>
          <span>{{ viewingCurrency === 'KHR' ? '៛ KHR (រៀល)' : '$ USD (ដុល្លារ)' }}</span>
          <span class="text-[10px] opacity-75">⇄</span>
        </button>

        <LanguageToggle variant="pill" />

        <button type="button" @click="exportIncomeCsv"
          class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 hover:bg-gray-700 text-xs font-semibold text-emerald-400 border border-emerald-500/30 transition">
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          <span>{{ currentLocale === 'km' ? 'ទាញយក CSV' : 'Export CSV' }}</span>
        </button>

        <button @click="printIncomeReport"
          class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-700 hover:bg-gray-600 text-xs font-semibold text-gray-200 border border-white/10 transition">
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M6.72 13.829c-.24-1.076-.672-2.03-1.28-2.829M18 10.5V6a2.25 2.25 0 0 0-2.25-2.25H8.25A2.25 2.25 0 0 0 6 6v4.5m12 0v6.75A2.25 2.25 0 0 1 15.75 19.5H8.25A2.25 2.25 0 0 1 6 17.25V10.5m12 0h2.25A2.25 2.25 0 0 1 22.5 12.75v3a2.25 2.25 0 0 1-2.25 2.25H18M6 10.5H3.75A2.25 2.25 0 0 0 1.5 12.75v3a2.25 2.25 0 0 0 2.25 2.25H6" />
          </svg>
          <span>{{ t('common.print') }}</span>
        </button>
      </div>
    </div>

    <!-- Timeframe Tabs -->
    <div class="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
      <button v-for="tf in timeframes" :key="tf.id"
        @click="selectedTimeframe = tf.id"
        :class="[
          'px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition border',
          selectedTimeframe === tf.id
            ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-600/25'
            : 'bg-gray-900/60 text-gray-300 hover:text-white hover:bg-gray-900 border-white/5'
        ]">
        {{ tf.label }}
      </button>
    </div>

    <!-- Financial Metric Cards (Key KPI Grid) -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

      <!-- 1. Net Income (Profit) -->
      <div class="bg-gray-900 border border-white/10 rounded-2xl p-5 shadow-lg space-y-3 relative overflow-hidden">
        <div class="absolute -right-4 -bottom-4 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl pointer-events-none"></div>
        <div class="flex items-center justify-between text-xs text-gray-400">
          <span class="font-medium">{{ t('income.netIncome') }}</span>
          <span class="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
            </svg>
          </span>
        </div>
        <div>
          <div
            :class="[
              'text-2xl sm:text-3xl font-extrabold tracking-tight',
              incomeData.totalIncome >= 0 ? 'text-emerald-400' : 'text-rose-400'
            ]"
          >
            {{ incomeData.totalIncome >= 0 ? '+' : '' }}{{ formatPrice(incomeData.totalIncome) }}
          </div>
          <p class="text-[11px] text-gray-400 font-mono mt-0.5">
            ≈ {{ incomeData.totalIncome >= 0 ? '+' : '' }}{{ formatAltPrice(incomeData.totalIncome) }}
          </p>
        </div>
        <div class="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-white/5">
          <span>{{ currentLocale === 'km' ? 'តម្លៃលក់ − ថ្លៃដើម' : 'Selling Price − Cost' }}</span>
          <span class="font-bold text-emerald-400">{{ incomeData.profitMargin }}% {{ t('income.profitMargin') }}</span>
        </div>
      </div>

      <!-- 2. Total Revenue (Sales) -->
      <div class="bg-gray-900 border border-white/10 rounded-2xl p-5 shadow-lg space-y-3">
        <div class="flex items-center justify-between text-xs text-gray-400">
          <span class="font-medium">{{ t('income.totalRevenue') }}</span>
          <span class="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6H2.25m0 0H3m0 0h1.5m0 0v11.25m0-11.25h16.5m0 0v11.25m0-11.25H21m0 0h.75m0 0v11.25m-18 0h18" />
            </svg>
          </span>
        </div>
        <div>
          <div class="text-2xl sm:text-3xl font-extrabold text-emerald-400 tracking-tight">
            {{ formatPrice(incomeData.totalRevenue) }}
          </div>
          <p class="text-[11px] text-gray-400 font-mono mt-0.5">
            ≈ {{ formatAltPrice(incomeData.totalRevenue) }}
          </p>
        </div>
        <div class="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-white/5">
          <span>{{ currentLocale === 'km' ? 'ការទូទាត់ពីអតិថិជន' : 'Customer Payments In' }}</span>
          <span class="font-semibold text-white">{{ incomeData.totalOrdersCount }} {{ currentLocale === 'km' ? 'ការលក់' : 'Orders' }}</span>
        </div>
      </div>

      <!-- 3. Cost of Goods (COGS) -->
      <div class="bg-gray-900 border border-white/10 rounded-2xl p-5 shadow-lg space-y-3">
        <div class="flex items-center justify-between text-xs text-gray-400">
          <span class="font-medium">{{ t('income.totalCost') }}</span>
          <span class="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
            </svg>
          </span>
        </div>
        <div>
          <div class="text-2xl sm:text-3xl font-extrabold text-amber-400 tracking-tight">
            {{ formatPrice(incomeData.totalCost) }}
          </div>
          <p class="text-[11px] text-gray-400 font-mono mt-0.5">
            ≈ {{ formatAltPrice(incomeData.totalCost) }}
          </p>
        </div>
        <div class="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-white/5">
          <span>{{ currentLocale === 'km' ? 'ចំណាយថ្លៃទិញទំនិញចូល' : 'Product Purchase Outlay' }}</span>
          <span class="font-semibold text-gray-300">{{ currentLocale === 'km' ? 'ថ្លៃដើម' : 'Cost Base' }}</span>
        </div>
      </div>

      <!-- 4. Profit Margin & Avg Order -->
      <div class="bg-gray-900 border border-white/10 rounded-2xl p-5 shadow-lg space-y-3">
        <div class="flex items-center justify-between text-xs text-gray-400">
          <span class="font-medium">{{ t('income.avgPerOrder') }}</span>
          <span class="p-1.5 rounded-lg bg-purple-500/10 text-purple-400">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
            </svg>
          </span>
        </div>
        <div>
          <div class="text-2xl sm:text-3xl font-extrabold text-purple-300 tracking-tight">
            {{ formatPrice(incomeData.averageIncomePerOrder) }}
          </div>
          <p class="text-[11px] text-gray-400 font-mono mt-0.5">
            ≈ {{ formatAltPrice(incomeData.averageIncomePerOrder) }}
          </p>
        </div>
        <div class="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-white/5">
          <span>{{ currentLocale === 'km' ? 'ចំណេញ / ការលក់' : 'Net Profit / Transaction' }}</span>
          <span class="font-semibold text-emerald-400">{{ incomeData.profitMargin }}% Return</span>
        </div>
      </div>

    </div>

    <!-- Timeline Chart (Visual Distribution) -->
    <div v-if="incomeData.timeline.length > 0" class="bg-gray-900 border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-sm font-bold text-white">{{ t('income.dailyTrend') }}</h3>
          <p class="text-xs text-gray-400 mt-0.5">{{ currentLocale === 'km' ? 'ការបែងចែកចំណូល និងប្រាក់ចំណេញតាមថ្ងៃ និងខែ' : 'Daily & monthly distribution of profit and revenue' }}</p>
        </div>
        <div class="flex items-center gap-4 text-xs">
          <span class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm bg-emerald-500"></span> {{ currentLocale === 'km' ? 'ចំណេញ' : 'Profit' }}</span>
          <span class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm bg-emerald-500"></span> {{ currentLocale === 'km' ? 'ចំណូល' : 'Revenue' }}</span>
          <span class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm bg-amber-500"></span> {{ currentLocale === 'km' ? 'ថ្លៃដើម' : 'Cost' }}</span>
        </div>
      </div>

      <div class="h-44 flex items-end gap-2 pt-6 pb-2 overflow-x-auto scrollbar-thin">
        <div v-for="point in incomeData.timeline" :key="point.date"
          class="flex-1 min-w-[38px] max-w-[60px] flex flex-col items-center gap-1 group relative">

          <!-- Tooltip -->
          <div class="absolute left-full mb-2 hidden group-hover:flex flex-col rounded-lg bg-gray-950 border border-white/10 p-2 text-[10px] shadow-xl z-20 whitespace-nowrap pointer-events-none">
            <span class="font-bold text-white">{{ point.date }}</span>
            <span class="text-emerald-400">{{ currentLocale === 'km' ? 'ចំណេញ' : 'Income' }}: {{ point.income >= 0 ? '+' : '' }}{{ formatPrice(point.income) }}</span>
            <span class="text-emerald-300">{{ currentLocale === 'km' ? 'ចំណូល' : 'Revenue' }}: {{ formatPrice(point.revenue) }}</span>
            <span class="text-amber-400">{{ currentLocale === 'km' ? 'ថ្លៃដើម' : 'Cost' }}: {{ formatPrice(point.cost) }}</span>
          </div>

          <div class="w-full flex items-end justify-center gap-1 h-32 bg-gray-800/40 rounded-t-lg p-0.5">
            <!-- Profit Bar -->
            <div :style="{ height: getBarHeight(point.income) }"
              class="w-3 rounded-t bg-emerald-500 transition-all duration-300 group-hover:bg-emerald-400"></div>
            <!-- Revenue Bar -->
            <div :style="{ height: getBarHeight(point.revenue) }"
              class="w-3 rounded-t bg-emerald-500/80 transition-all duration-300 group-hover:bg-emerald-400"></div>
          </div>

          <!-- Date label -->
          <span class="text-[9px] text-gray-400 truncate w-full text-center">{{ point.date.slice(-5) }}</span>
        </div>
      </div>
    </div>

    <!-- Top Profit-Making Products Leaderboard -->
    <div class="bg-gray-900 border border-white/10 rounded-2xl overflow-hidden shadow-lg space-y-3">
      <div class="p-5 border-b border-white/10 flex items-center justify-between">
        <div>
          <h3 class="text-sm font-bold text-white">{{ t('income.topProducts') }}</h3>
          <p class="text-xs text-gray-400 mt-0.5">{{ currentLocale === 'km' ? 'រៀបតាមប្រាក់ចំណេញសុទ្ធសរុប (ចំនួនលក់ × ចំណេញក្នុង១ឯកតា)' : 'Ranked by total net income (Units Sold × Unit Profit)' }}</p>
        </div>
        <span class="text-xs text-gray-400 font-semibold">{{ incomeData.topProducts.length }} {{ currentLocale === 'km' ? 'មុខទំនិញត្រូវបានវិភាគ' : 'products analyzed' }}</span>
      </div>

      <div v-if="incomeData.topProducts.length === 0" class="p-10 text-center text-gray-500 text-xs">
        {{ currentLocale === 'km' ? 'មិនទាន់មានទិន្នន័យការលក់សម្រាប់ចន្លោះពេលនេះទេ។ សូមដំណើរការការលក់នៅបញ្ជរដើម្បីមើលរបាយការណ៍។' : 'No sales recorded in this timeframe yet. Process sales in the register to see product income breakdowns.' }}
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs text-gray-300">
          <thead class="bg-gray-800/80 text-[11px] uppercase tracking-wider text-gray-400 border-b border-white/5">
            <tr>
              <th class="py-3 px-4">{{ t('products.productName') }}</th>
              <th class="py-3 px-3 text-center">{{ currentLocale === 'km' ? 'ចំនួនលក់' : 'Units Sold' }}</th>
              <th class="py-3 px-3 text-right">{{ t('products.sellingPrice') }}</th>
              <th class="py-3 px-3 text-right">{{ t('products.costPrice') }}</th>
              <th class="py-3 px-3 text-right">{{ t('income.unitProfit') }}</th>
              <th class="py-3 px-3 text-right">{{ t('income.totalRevenue') }}</th>
              <th class="py-3 px-3 text-right">{{ t('income.totalCost') }}</th>
              <th class="py-3 px-4 text-right">{{ t('income.netIncome') }}</th>
              <th class="py-3 px-3 text-center">{{ t('income.profitMargin') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5">
            <tr v-for="(prod, idx) in incomeData.topProducts" :key="prod.id || prod.name" class="hover:bg-white/5 transition">
              <td class="py-3 px-4 flex items-center gap-3">
                <span class="text-[10px] font-bold text-gray-500 w-4">{{ idx + 1 }}</span>
                <img :src="prod.image || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=150'"
                  class="h-9 w-9 rounded-lg object-cover bg-gray-800 shrink-0" />
                <div>
                  <p class="font-medium text-white truncate max-w-[180px]">{{ prod.name }}</p>
                  <span class="text-[10px] text-gray-400">{{ prod.category }}</span>
                </div>
              </td>
              <td class="py-3 px-3 text-center font-bold text-white">{{ prod.unitsSold }}</td>
              <td class="py-3 px-3 text-right font-mono">{{ formatPrice(prod.unitPrice) }}</td>
              <td class="py-3 px-3 text-right font-mono text-amber-400">{{ formatPrice(prod.unitCost) }}</td>
              <td class="py-3 px-3 text-right font-mono font-semibold text-emerald-400">
                {{ prod.unitProfit >= 0 ? '+' : '' }}{{ formatPrice(prod.unitProfit) }}
              </td>
              <td class="py-3 px-3 text-right font-mono text-gray-200">{{ formatPrice(prod.revenue) }}</td>
              <td class="py-3 px-3 text-right font-mono text-amber-400">{{ formatPrice(prod.cost) }}</td>
              <td class="py-3 px-4 text-right font-mono font-bold text-emerald-400 text-sm">
                {{ prod.profit >= 0 ? '+' : '' }}{{ formatPrice(prod.profit) }}
              </td>
              <td class="py-3 px-3 text-center">
                <span :class="[
                  'px-2 py-0.5 rounded-full text-[10px] font-bold',
                  prod.margin >= 40 ? 'bg-emerald-500/15 text-emerald-300' :
                  prod.margin >= 20 ? 'bg-emerald-500/15 text-emerald-300' :
                  'bg-amber-500/15 text-amber-300'
                ]">
                  {{ prod.margin }}%
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

  </div>
</template>