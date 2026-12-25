<script setup>
import { ref, computed } from 'vue'
import { posState, posService, printThermalReceipt } from '@/utils/posStorage'
import { downloadCsvFile } from '@/utils/csvExport'
import LanguageToggle from '@/components/LanguageToggle.vue'
import { t, currentLocale, viewingCurrency, toggleViewingCurrency, formatCurrency, formatOrderAmount } from '@/utils/i18n'

// State
const searchQuery = ref('')
const selectedTimeframe = ref('all') // 'today' | 'week' | 'all'
const activeReceipt = ref(null)

// Void / Refund Modal State (Merchant PIN Protected)
const refundTargetOrder = ref(null)
const refundPin = ref('')
const refundReason = ref('')
const refundError = ref('')
const isRefunding = ref(false)
const refundToast = ref('')

function isOrderRefunded(order) {
  return order?.status === 'Refunded' || order?.status === 'Cancelled'
}

function openRefundModal(order) {
  refundTargetOrder.value = order
  refundPin.value = ''
  refundReason.value = ''
  refundError.value = ''
}

function closeRefundModal() {
  refundTargetOrder.value = null
  refundPin.value = ''
  refundReason.value = ''
  refundError.value = ''
}

async function submitRefund() {
  if (!refundTargetOrder.value) return
  refundError.value = ''
  if (!refundPin.value.trim()) {
    refundError.value = currentLocale.value === 'km'
      ? 'សូមបញ្ចូលលេខកូដ PIN ម្ចាស់ហាង'
      : 'Please enter the Merchant PIN or password'
    return
  }

  isRefunding.value = true
  try {
    const orderId = refundTargetOrder.value.id || refundTargetOrder.value.orderId
    const res = await posService.refundOrder(orderId, refundPin.value.trim(), refundReason.value.trim())
    if (res.success) {
      closeRefundModal()
      refundToast.value = currentLocale.value === 'km'
        ? `បានបង្វិលប្រាក់វិក្កយបត្រ ${orderId} និងស្តារស្តុកឡើងវិញដោយជោគជ័យ!`
        : `Order ${orderId} refunded and stock restored.`
      setTimeout(() => { refundToast.value = '' }, 3500)
    } else {
      refundError.value = res.message || 'Refund failed'
    }
  } finally {
    isRefunding.value = false
  }
}

function exportOrdersCsv() {
  const headers = ['Order ID', 'Date', 'Status', 'Cashier', 'Payment Method', 'Currency', 'Items', 'Discount', 'Tax', 'Total', 'Total (USD)', 'Total (KHR)', 'Refund Reason']
  const rows = filteredOrders.value.map(o => {
    const rate = parseFloat(o.exchangeRate) || exchangeRate.value
    const isKhr = o.currencyCode === 'KHR' || o.currency === '៛'
    const usd = o.totalUSD != null ? o.totalUSD : (isKhr ? (o.total || 0) / rate : (o.total || 0))
    const khr = o.totalKHR != null ? o.totalKHR : Math.round(usd * rate)
    const itemsSummary = (o.items || []).map(i => `${i.name} x${i.quantity}`).join(' | ')
    return [
      o.id || o.orderId || '',
      new Date(o.timestamp).toISOString(),
      o.status || 'Completed',
      o.cashier || 'Cashier 01',
      o.paymentMethod || 'Cash',
      o.currencyCode || (isKhr ? 'KHR' : 'USD'),
      itemsSummary,
      o.discount || 0,
      o.tax || 0,
      o.total || 0,
      Number(usd).toFixed(2),
      Math.round(khr),
      o.refundReason || ''
    ]
  })
  const dateTag = new Date().toISOString().slice(0, 10)
  downloadCsvFile(`sales-orders-${selectedTimeframe.value}-${dateTag}.csv`, headers, rows)
}

// Filtering orders
const filteredOrders = computed(() => {
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const sevenDaysAgo = todayStart - (7 * 24 * 60 * 60 * 1000)

  return posState.orders.filter(order => {
    const orderTime = new Date(order.timestamp).getTime()

    // Time filter
    if (selectedTimeframe.value === 'today' && orderTime < todayStart) {
      return false
    }
    if (selectedTimeframe.value === 'week' && orderTime < sevenDaysAgo) {
      return false
    }

    // Search filter
    const query = searchQuery.value.trim().toLowerCase()
    if (!query) return true

    const matchesId = (order.id || '').toLowerCase().includes(query)
    const matchesItems = (order.items || []).some(item => (item.name || '').toLowerCase().includes(query))
    const matchesMethod = (order.paymentMethod || '').toLowerCase().includes(query)
    return matchesId || matchesItems || matchesMethod
  })
})

const exchangeRate = computed(() => {
  return parseFloat(posState.settings.khrExchangeRate) || 4100
})

// Metrics normalized to USD and converted to active viewing currency (exclude Refunded/Cancelled orders)
const activeOrders = computed(() => {
  return filteredOrders.value.filter(o => !isOrderRefunded(o))
})

const totalRevenueUSD = computed(() => {
  return activeOrders.value.reduce((sum, o) => {
    if (o.totalUSD != null) return sum + o.totalUSD
    const rate = parseFloat(o.exchangeRate) || exchangeRate.value
    if (o.currencyCode === 'KHR' || o.currency === '៛') {
      return sum + (o.total / rate)
    }
    return sum + (o.total || 0)
  }, 0)
})

const totalOrdersCount = computed(() => {
  return activeOrders.value.length
})

const averageBasketUSD = computed(() => {
  if (totalOrdersCount.value === 0) return 0
  return totalRevenueUSD.value / totalOrdersCount.value
})

const paymentBreakdownUSD = computed(() => {
  const counts = { Cash: 0, 'QR Code': 0, 'KHQR': 0, Card: 0 }
  activeOrders.value.forEach(o => {
    const method = o.paymentMethod === 'KHQR' ? 'QR Code' : o.paymentMethod
    const rate = parseFloat(o.exchangeRate) || exchangeRate.value
    const valUSD = o.totalUSD != null ? o.totalUSD : (o.currencyCode === 'KHR' || o.currency === '៛' ? o.total / rate : o.total)
    if (counts[method] !== undefined) {
      counts[method] += valUSD
    } else {
      counts[method] = valUSD
    }
  })
  return counts
})

function viewReceipt(order) {
  activeReceipt.value = order
}

function printReceipt() {
  if (activeReceipt.value) {
    printThermalReceipt(activeReceipt.value, posState.settings)
  } else {
    window.print()
  }
}

// Receipt specific formatters for modal
function formatModalItemPrice(item, order) {
  const isKhr = order.currencyCode === 'KHR' || order.currency === '៛'
  const rate = parseFloat(order.exchangeRate) || exchangeRate.value
  if (isKhr) {
    const price = item.priceKHR != null ? item.priceKHR : Math.round((parseFloat(item.price) || 0) * rate)
    return `${Math.round(price).toLocaleString()} ៛`
  }
  const price = item.priceUSD != null ? item.priceUSD : (parseFloat(item.price) || 0)
  return `$${price.toFixed(2)}`
}

function formatModalItemSubtotal(item, order) {
  const isKhr = order.currencyCode === 'KHR' || order.currency === '៛'
  const rate = parseFloat(order.exchangeRate) || exchangeRate.value
  if (isKhr) {
    const sub = item.subtotalKHR != null ? item.subtotalKHR : Math.round((parseFloat(item.subtotal || item.price * item.quantity) || 0) * rate)
    return `${Math.round(sub).toLocaleString()} ៛`
  }
  const sub = item.subtotalUSD != null ? item.subtotalUSD : (parseFloat(item.subtotal || item.price * item.quantity) || 0)
  return `$${sub.toFixed(2)}`
}

function formatOrderRowTotal(order) {
  const isKhr = order.currencyCode === 'KHR' || order.currency === '៛'
  const rate = parseFloat(order.exchangeRate) || exchangeRate.value
  if (isKhr) {
    const khrVal = order.totalKHR != null ? order.totalKHR : Math.round(order.total)
    const usdVal = order.totalUSD != null ? order.totalUSD : (order.total / rate)
    return {
      primary: `${khrVal.toLocaleString()} ៛`,
      secondary: `≈ $${usdVal.toFixed(2)}`
    }
  } else {
    const usdVal = order.totalUSD != null ? order.totalUSD : order.total
    const khrVal = order.totalKHR != null ? order.totalKHR : Math.round(usdVal * rate)
    return {
      primary: `$${usdVal.toFixed(2)}`,
      secondary: `≈ ${khrVal.toLocaleString()} ៛`
    }
  }
}
</script>

<template>
  <div class="min-h-screen bg-gray-800 p-6 space-y-6">

    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <div class="flex items-center gap-3">
          <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('orders.title') }}</h1>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            {{ totalOrdersCount }} {{ t('common.actions') ? t('orders.totalOrders') : 'Orders' }}
          </span>
        </div>
        <p class="text-sm text-gray-400 mt-1">{{ t('orders.subtitle') }}</p>
      </div>

      <!-- Controls: Language Toggle, Viewing Currency, Timeframe -->
      <div class="flex flex-wrap items-center gap-2 self-start sm:self-auto">
        <!-- Viewing Currency Pill -->
        <button type="button" @click="toggleViewingCurrency"
          class="px-2.5 py-1.5 rounded-xl border border-white/10 text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
          :class="viewingCurrency === 'KHR' ? 'bg-red-500/20 text-red-300 border-red-500/30' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'"
          :title="`Click to switch viewing currency (Currently: ${viewingCurrency})`">
          <span class="text-gray-400 font-normal">{{ t('orders.viewCurrency') }}:</span>
          <span>{{ viewingCurrency === 'KHR' ? '៛ KHR (រៀល)' : '$ USD (ដុល្លារ)' }}</span>
          <span class="text-[10px] opacity-75">⇄</span>
        </button>

        <!-- Global Language Switcher -->
        <LanguageToggle variant="pill" />

        <!-- Export CSV Button -->
        <button type="button" @click="exportOrdersCsv" :disabled="filteredOrders.length === 0"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-gray-700 text-xs font-semibold text-emerald-400 border border-emerald-500/30 transition disabled:opacity-40">
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          <span>{{ currentLocale === 'km' ? 'ទាញយក CSV' : 'Export CSV' }}</span>
        </button>

        <!-- Timeframe Pills -->
        <div class="flex rounded-xl bg-gray-900 p-1 border border-white/10">
          <button v-for="tf in [
            { label: t('orders.today'), val: 'today' },
            { label: t('orders.week'), val: 'week' },
            { label: t('orders.allTime'), val: 'all' }
          ]"
            :key="tf.val" @click="selectedTimeframe = tf.val" :class="[
              'px-3 py-1 rounded-lg text-xs font-semibold transition',
              selectedTimeframe === tf.val ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25' : 'text-gray-400 hover:text-white'
            ]">
            {{ tf.label }}
          </button>
        </div>
      </div>
    </div>

    <!-- Summary Metrics with Dynamic Dual Currency -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <!-- Period Revenue -->
      <div class="bg-gray-800 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p class="text-xs text-gray-400 font-medium">{{ t('orders.periodRevenue') }}</p>
          <p class="text-2xl font-black text-emerald-400 mt-1">
            {{ formatCurrency(totalRevenueUSD) }}
          </p>
          <p class="text-[10px] text-gray-400 mt-0.5">
            {{ viewingCurrency === 'KHR' ? `≈ $${totalRevenueUSD.toFixed(2)} USD` : `≈ ${Math.round(totalRevenueUSD * exchangeRate).toLocaleString()} ៛ KHR` }}
          </p>
        </div>
        <div class="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6H2.25m0 0v10.5m0 0h.75A.75.75 0 0 1 3.75 17v.75m0-13.25h16.5m0 0v.75a.75.75 0 0 0 .75.75h.75m0 0v10.5m0 0h-.75a.75.75 0 0 0-.75.75v.75m0-13.25H3.75m16.5 13.25H3.75m16.5 0v-10.5M3.75 18.75v-10.5M9 12a3 3 0 1 1 6 0 3 3 0 0 1-6 0Z" />
          </svg>
        </div>
      </div>

      <!-- Orders Count -->
      <div class="bg-gray-800 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p class="text-xs text-gray-400 font-medium">{{ t('orders.totalOrders') }}</p>
          <p class="text-2xl font-black text-white mt-1">{{ totalOrdersCount }}</p>
          <p class="text-[10px] text-gray-400 mt-0.5">{{ t('common.actions') ? 'Transactions completed' : '' }}</p>
        </div>
        <div class="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
          </svg>
        </div>
      </div>

      <!-- Average Basket -->
      <div class="bg-gray-800 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p class="text-xs text-gray-400 font-medium">{{ t('orders.avgBasket') }}</p>
          <p class="text-2xl font-black text-white mt-1">{{ formatCurrency(averageBasketUSD) }}</p>
          <p class="text-[10px] text-gray-400 mt-0.5">
            {{ viewingCurrency === 'KHR' ? `≈ $${averageBasketUSD.toFixed(2)}` : `≈ ${Math.round(averageBasketUSD * exchangeRate).toLocaleString()} ៛` }}
          </p>
        </div>
        <div class="h-10 w-10 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex items-center justify-center">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
          </svg>
        </div>
      </div>

      <!-- Payment Breakdown -->
      <div class="bg-gray-800 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p class="text-xs text-gray-400 font-medium">Payment Share</p>
          <div class="flex flex-col gap-1 mt-1 text-xs text-gray-300">
            <div class="flex items-center gap-1.5">
              <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
              <span class="text-gray-400">Cash:</span>
              <span class="font-bold text-white">{{ formatCurrency(paymentBreakdownUSD.Cash) }}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="h-2 w-2 rounded-full bg-red-400"></span>
              <span class="text-gray-400">KHQR:</span>
              <span class="font-bold text-white">{{ formatCurrency(paymentBreakdownUSD['QR Code']) }}</span>
            </div>
          </div>
        </div>
        <div class="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
          </svg>
        </div>
      </div>
    </div>

    <!-- Search Bar -->
    <div class="bg-gray-800 border border-white/10 rounded-2xl p-4">
      <div class="relative">
        <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
          <svg class="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
          </svg>
        </div>
        <input v-model="searchQuery" type="text" :placeholder="t('orders.searchOrders')"
          class="w-full rounded-xl bg-gray-800 pl-9 pr-4 py-2 text-sm text-white placeholder-gray-400 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
      </div>
    </div>

    <!-- Orders Table -->
    <div class="bg-gray-800 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm text-gray-300">
          <thead class="bg-gray-800 border-b border-white/10 text-xs text-gray-400 uppercase tracking-wider">
            <tr>
              <th class="py-3.5 px-4">{{ t('orders.orderId') }}</th>
              <th class="py-3.5 px-4">{{ t('orders.dateTime') }}</th>
              <th class="py-3.5 px-4">{{ t('orders.itemsSold') }}</th>
              <th class="py-3.5 px-4">{{ t('orders.payment') }}</th>
              <th class="py-3.5 px-4 text-right">{{ t('register.tax') }}</th>
              <th class="py-3.5 px-4 text-right">{{ t('receipt.grandTotal') }}</th>
              <th class="py-3.5 px-4 text-center">{{ t('common.actions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5">
            <tr v-if="filteredOrders.length === 0">
              <td colspan="7" class="py-12 text-center text-gray-500">
                {{ t('orders.noOrders') }}
              </td>
            </tr>

            <tr v-for="order in filteredOrders" :key="order.id" class="hover:bg-white/[0.02] transition">
              <!-- ID -->
              <td class="py-3.5 px-4 font-mono font-bold text-white">
                {{ order.id }}
              </td>

              <!-- Date -->
              <td class="py-3.5 px-4 text-xs text-gray-400">
                {{ new Date(order.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) }}
              </td>

              <!-- Items Breakdown -->
              <td class="py-3.5 px-4">
                <div class="flex flex-col">
                  <span class="text-xs text-gray-200">
                    {{ (order.items || []).map(i => `${i.name} (×${i.quantity})`).join(', ') }}
                  </span>
                  <span class="text-[11px] text-gray-500 mt-0.5">
                    {{ (order.items || []).reduce((s, i) => s + i.quantity, 0) }} {{ t('common.units') }}
                  </span>
                </div>
              </td>

              <!-- Payment Method with Badge & Currency indicator -->
              <td class="py-3.5 px-4">
                <div class="flex flex-col gap-0.5">
                  <span :class="[
                    'px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 w-max',
                    order.paymentMethod === 'Cash'
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : order.paymentMethod === 'QR Code' || order.paymentMethod === 'KHQR'
                        ? 'bg-red-500/10 text-red-400 border border-red-500/20'
                        : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  ]">
                    <!-- Cash Icon -->
                    <svg v-if="order.paymentMethod === 'Cash'" class="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6H2.25m0 0v10.5m0 0h.75A.75.75 0 0 1 3.75 17v.75m0-13.25h16.5m0 0v.75a.75.75 0 0 0 .75.75h.75m0 0v10.5m0 0h-.75a.75.75 0 0 0-.75.75v.75m0-13.25H3.75m16.5 13.25H3.75m16.5 0v-10.5M3.75 18.75v-10.5M9 12a3 3 0 1 1 6 0 3 3 0 0 1-6 0Z" />
                    </svg>
                    <!-- Card Icon -->
                    <svg v-else class="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
                    </svg>
                    <span>{{ order.paymentMethod === 'QR Code' || order.paymentMethod === 'KHQR' ? 'Bakong KHQR' : order.paymentMethod }}</span>
                  </span>
                  <span class="text-[10px] text-gray-500 font-mono">
                    {{ order.currencyCode === 'KHR' || order.currency === '៛' ? '៛ Khmer Riel' : '$ US Dollar' }}
                  </span>
                </div>
              </td>

              <!-- Tax -->
              <td class="py-3.5 px-4 text-right text-xs text-gray-400">
                {{ formatOrderAmount(order, 'tax') }}
              </td>

              <!-- Total (Displays in original paid currency, plus converted equivalent) -->
              <td class="py-3.5 px-4 text-right">
                <div class="flex flex-col items-end">
                  <span :class="['font-black text-base', isOrderRefunded(order) ? 'line-through text-red-400' : 'text-white']">
                    {{ formatOrderRowTotal(order).primary }}
                  </span>
                  <span v-if="isOrderRefunded(order)"
                    class="mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-500/15 text-red-400 border border-red-500/30">
                    {{ currentLocale === 'km' ? 'បានបង្វិលប្រាក់' : 'Refunded' }}
                  </span>
                  <span v-else class="text-[10px] text-gray-400">
                    {{ formatOrderRowTotal(order).secondary }}
                  </span>
                </div>
              </td>

              <!-- Action -->
              <td class="py-3.5 px-4 text-center">
                <div class="flex items-center justify-center gap-1.5">
                  <button @click="viewReceipt(order)"
                    class="px-3 py-1.5 rounded-lg bg-gray-800 text-xs font-semibold text-emerald-400 hover:text-white hover:bg-emerald-600 transition ring-1 ring-white/10">
                    {{ t('receipt.reprintReceipt') }}
                  </button>
                  <button v-if="!isOrderRefunded(order)" @click="openRefundModal(order)"
                    class="px-2.5 py-1.5 rounded-lg bg-red-500/10 text-xs font-semibold text-red-400 hover:text-white hover:bg-red-600 transition border border-red-500/20">
                    {{ currentLocale === 'km' ? 'បង្វិល' : 'Refund' }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- REPRINT RECEIPT MODAL -->
    <div v-if="activeReceipt"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
      <div class="bg-white text-gray-900 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-6 font-mono text-xs space-y-4 print:p-0 print:shadow-none print:w-full">

        <div class="text-center space-y-1">
          <h2 class="text-base font-black tracking-tight text-gray-900 uppercase">
            {{ posState.settings.storeName }}
          </h2>
          <p class="text-[11px] text-gray-600">{{ posState.settings.branch }}</p>
          <p class="text-[10px] text-gray-500">{{ posState.settings.address }}</p>
          <p class="text-[10px] text-gray-500">Tel: {{ posState.settings.phone }}</p>
          <span class="inline-block mt-1 px-2 py-0.5 rounded bg-gray-200 text-[10px] font-bold text-gray-700">
            DUPLICATE / REPRINT
          </span>
        </div>

        <div class="border-t border-b border-dashed border-gray-400 py-2 space-y-1 text-[11px] text-gray-700">
          <div class="flex justify-between">
            <span>{{ t('receipt.receiptNo') }}</span>
            <span class="font-bold">{{ activeReceipt.id }}</span>
          </div>
          <div class="flex justify-between">
            <span>{{ t('receipt.date') }}</span>
            <span>{{ new Date(activeReceipt.timestamp).toLocaleString() }}</span>
          </div>
          <div class="flex justify-between">
            <span>{{ t('receipt.cashier') }}</span>
            <span>{{ activeReceipt.cashier }}</span>
          </div>
          <div class="flex justify-between">
            <span>{{ t('common.currency') }}:</span>
            <span class="font-bold">{{ activeReceipt.currencyCode === 'KHR' || activeReceipt.currency === '៛' ? '៛ Khmer Riel' : '$ US Dollar' }}</span>
          </div>
        </div>

        <!-- Itemized Lines -->
        <div class="space-y-1.5 text-[11px]">
          <div class="flex justify-between font-bold border-b border-gray-300 pb-1 text-gray-800">
            <span>{{ t('receipt.item') }}</span>
            <span>{{ t('receipt.qtyPrice') }}</span>
            <span>{{ t('receipt.total') }}</span>
          </div>
          <div v-for="item in activeReceipt.items" :key="item.id" class="flex justify-between text-gray-800">
            <span class="truncate max-w-[120px]">{{ item.name }}</span>
            <span class="text-gray-600">{{ item.quantity }} × {{ formatModalItemPrice(item, activeReceipt) }}</span>
            <span class="font-semibold">{{ formatModalItemSubtotal(item, activeReceipt) }}</span>
          </div>
        </div>

        <!-- Totals in Exact Receipt Currency -->
        <div class="border-t border-dashed border-gray-400 pt-2 space-y-1 text-[11px]">
          <div class="flex justify-between text-gray-700">
            <span>{{ t('receipt.subtotal') }}</span>
            <span>{{ formatOrderAmount(activeReceipt, 'subtotal', activeReceipt.currencyCode) }}</span>
          </div>
          <div v-if="(activeReceipt.discount || 0) > 0" class="flex justify-between text-emerald-700">
            <span>{{ t('receipt.discount') }}</span>
            <span>-{{ formatOrderAmount(activeReceipt, 'discount', activeReceipt.currencyCode) }}</span>
          </div>
          <div class="flex justify-between text-gray-700">
            <span>{{ t('receipt.tax') }} ({{ posState.settings.taxRate }}%):</span>
            <span>{{ formatOrderAmount(activeReceipt, 'tax', activeReceipt.currencyCode) }}</span>
          </div>
          <div class="flex justify-between font-black text-sm border-t border-gray-800 pt-1 text-gray-950">
            <span>{{ t('receipt.grandTotal') }}</span>
            <span>{{ formatOrderAmount(activeReceipt, 'total', activeReceipt.currencyCode) }}</span>
          </div>
          <div class="flex justify-between text-gray-700 pt-1">
            <span>{{ t('receipt.paymentMethod') }}</span>
            <span class="font-bold">{{ activeReceipt.paymentMethod === 'QR Code' || activeReceipt.paymentMethod === 'KHQR' ? 'Bakong KHQR' : activeReceipt.paymentMethod }}</span>
          </div>
          <div class="flex justify-between text-gray-700">
            <span>{{ t('receipt.amountPaid') }}</span>
            <span>{{ formatOrderAmount(activeReceipt, 'amountTendered', activeReceipt.currencyCode) }}</span>
          </div>
          <div class="flex justify-between text-gray-700">
            <span>{{ t('receipt.change') }}</span>
            <span>{{ formatOrderAmount(activeReceipt, 'change', activeReceipt.currencyCode) }}</span>
          </div>
        </div>

        <div class="border-t border-dashed border-gray-400 pt-3 text-center text-[10px] text-gray-600 whitespace-pre-line">
          {{ posState.settings.receiptFooter || t('receipt.thankYou') }}
        </div>

        <div class="pt-2 flex gap-2 print:hidden">
          <button @click="printReceipt"
            class="flex-1 py-2.5 rounded-xl bg-gray-900 text-white font-sans font-semibold text-xs hover:bg-gray-800 transition">
            {{ t('receipt.printReceipt') }}
          </button>
          <button @click="activeReceipt = null"
            class="flex-1 py-2.5 rounded-xl bg-gray-200 text-gray-900 font-sans font-semibold text-xs hover:bg-gray-300 transition">
            {{ t('common.close') }}
          </button>
        </div>

      </div>
    </div>

    <!-- REFUND / VOID ORDER MODAL (Merchant PIN Required) -->
    <div v-if="refundTargetOrder" role="dialog" aria-modal="true"
      @click.self="closeRefundModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div class="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl p-6 space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h3 class="text-base font-bold text-white">
              {{ currentLocale === 'km' ? 'បង្វិលប្រាក់ / លុបវិក្កយបត្រ' : 'Void / Refund Order' }}
            </h3>
            <p class="text-xs text-gray-400 mt-0.5 font-mono">{{ refundTargetOrder.id }}</p>
          </div>
          <button @click="closeRefundModal" class="text-gray-400 hover:text-white p-1">✕</button>
        </div>

        <p class="text-xs text-gray-300 leading-relaxed">
          {{ currentLocale === 'km'
            ? 'ការបង្វិលប្រាក់នឹងស្តារស្តុកទំនិញឡើងវិញ និងដកចំណូលនេះចេញពីរបាយការណ៍លក់។ ត្រូវការលេខកូដ PIN ម្ចាស់ហាង។'
            : 'Refunding restores item quantities back into stock and excludes this order from revenue and profit totals. Merchant PIN is required.' }}
        </p>

        <form @submit.prevent="submitRefund" autocomplete="off" class="space-y-3">
          <div>
            <label class="block text-xs font-medium text-gray-300 mb-1">
              {{ currentLocale === 'km' ? 'មូលហេតុ (បើមាន)' : 'Reason (Optional)' }}
            </label>
            <input v-model="refundReason" type="text" maxlength="200"
              :placeholder="currentLocale === 'km' ? 'ឧ. អតិថិជនប្តូរទំនិញ' : 'e.g. Customer return, wrong item'"
              class="w-full px-3 py-2 rounded-xl bg-gray-800 text-white text-xs ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
          </div>

          <div>
            <label class="block text-xs font-medium text-gray-300 mb-1">
              {{ currentLocale === 'km' ? 'លេខកូដ PIN ម្ចាស់ហាង' : 'Merchant PIN / Password' }} *
            </label>
            <input v-model="refundPin" type="text" name="pos-refund-pin" maxlength="6" inputmode="numeric"
              autocomplete="one-time-code" placeholder="••••"
              style="-webkit-text-security: disc;"
              class="w-full px-3.5 py-2.5 rounded-xl bg-gray-800 text-white text-center tracking-widest text-lg font-mono ring-1 ring-white/10 focus:ring-2 focus:ring-red-500 outline-none" />
          </div>

          <p v-if="refundError" class="text-xs text-red-400 font-medium text-center">{{ refundError }}</p>

          <div class="pt-2 flex gap-2">
            <button type="button" @click="closeRefundModal"
              class="flex-1 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-semibold transition">
              {{ t('common.cancel') }}
            </button>
            <button type="submit" :disabled="isRefunding"
              class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold transition">
              {{ isRefunding
                ? (currentLocale === 'km' ? 'កំពុងដំណើរការ...' : 'Processing...')
                : (currentLocale === 'km' ? 'បញ្ជាក់បង្វិលប្រាក់' : 'Confirm Refund') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Refund Success Toast -->
    <div v-if="refundToast"
      class="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-gray-900 border border-emerald-500/30 text-emerald-400 text-xs font-semibold shadow-2xl">
      ✓ {{ refundToast }}
    </div>

  </div>
</template>
