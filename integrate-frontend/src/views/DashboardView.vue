<script setup>
import { ref, onMounted, watch, nextTick } from 'vue';
import api from '@/utils/api';
import { useRouter, useRoute, RouterLink } from 'vue-router';
import { posState, posService } from '@/utils/posStorage';
import { clearToken } from '@/utils/token';
import ThemeToggle from '@/components/ThemeToggle.vue';
import LanguageToggle from '@/components/LanguageToggle.vue';
import { t, currentLocale } from '@/utils/i18n';
import brandLogo from '@/assets/logo.png';

const router = useRouter()
const route = useRoute()
const mobileMenuOpen = ref(false)

// Role switcher modal state
const showRoleModal = ref(false)
const pinInput = ref('')
const setupPinConfirm = ref('')
const pinInputRef = ref(null)
const pinError = ref('')
const switchToast = ref('')
const isVerifyingPin = ref(false)

function focusPinInput() {
  nextTick(() => {
    pinInputRef.value?.focus()
  })
}

onMounted(() => {
  if (route.query.restricted === 'merchant') {
    showRoleModal.value = true
    pinError.value = t('role.accessRestricted')
    focusPinInput()
  }
  posService.sync()
})

watch(() => route.query.restricted, (val) => {
  if (val === 'merchant') {
    showRoleModal.value = true
    pinError.value = t('role.accessRestricted')
    focusPinInput()
  }
})

function openRoleModal() {
  mobileMenuOpen.value = false
  pinInput.value = ''
  setupPinConfirm.value = ''
  pinError.value = ''
  showRoleModal.value = true
  focusPinInput()
}

function handleSwitchToStaff() {
  posService.switchToStaff()
  showRoleModal.value = false
  triggerToast(t('role.lockNotice'))
  // If currently on income or settings, navigate back to register
  if (route.path.includes('/income') || route.path.includes('/settings')) {
    router.push('/dashboard')
  }
}

async function handleSetupInitialPin() {
  pinError.value = ''
  const pin = pinInput.value.trim()
  if (!/^\d{4,6}$/.test(pin)) {
    pinError.value = currentLocale.value === 'km'
      ? 'លេខកូដ PIN ត្រូវតែជាលេខ ៤ ទៅ ៦ ខ្ទង់'
      : 'PIN must be 4 to 6 numeric digits'
    return
  }
  if (pin !== setupPinConfirm.value.trim()) {
    pinError.value = currentLocale.value === 'km'
      ? 'លេខកូដ PIN បញ្ជាក់មិនត្រូវគ្នាទេ'
      : 'PIN confirmation does not match'
    return
  }

  isVerifyingPin.value = true
  try {
    const res = await posService.setupInitialPin(pin)
    if (res.success) {
      showRoleModal.value = false
      pinInput.value = ''
      setupPinConfirm.value = ''
      triggerToast(t('role.unlockSuccess'))
    } else {
      pinError.value = res.message || 'Failed to create PIN'
    }
  } finally {
    isVerifyingPin.value = false
  }
}

async function handleSwitchToMerchant() {
  pinError.value = ''
  if (!pinInput.value.trim()) {
    pinError.value = currentLocale.value === 'km' ? 'សូមបញ្ចូលលេខកូដសម្ងាត់ ឬពាក្យសម្ងាត់' : 'Please enter your PIN or account password'
    return
  }

  isVerifyingPin.value = true
  try {
    const res = await posService.switchToMerchant(pinInput.value)
    if (res.success) {
      showRoleModal.value = false
      pinInput.value = ''
      triggerToast(t('role.unlockSuccess'))
    } else {
      pinError.value = t('role.invalidPin')
    }
  } catch {
    pinError.value = t('role.invalidPin')
  } finally {
    isVerifyingPin.value = false
  }
}

function triggerToast(msg) {
  switchToast.value = msg
  setTimeout(() => {
    switchToast.value = ''
  }, 3500)
}

async function handleLogout() {
  try {
    await api.post('/auth/logout', {}, {
      withCredentials: true
    })
  } catch (err) {
    console.log(err)
  } finally {
    posService.clearUserState()
    clearToken()
    localStorage.removeItem("user")
    router.push('/')
  }
}
</script>

<template>
  <div class="min-h-screen bg-gray-800 flex flex-col lg:flex-row text-white">

    <aside class="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-gray-800 border-r border-white/10 z-20">
      <div class="flex h-16 items-center justify-between gap-2 px-4 border-b border-white/10 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
          <div class="flex h-10 w-10 items-center justify-center shrink-0">
            <img :src="brandLogo" alt="POS Logo" class="h-full w-full object-contain" />
          </div>
          <div class="min-w-0">
            <h2 class="text-sm font-bold text-white truncate leading-tight">{{ posState.settings.storeName }}</h2>
            <span class="inline-block text-[10px] text-emerald-300 font-semibold uppercase tracking-wider">{{ t('nav.posTerminal') }}</span>
          </div>
        </div>
      </div>

      <!-- Role Mode Pill in Desktop Sidebar -->
      <div class="px-3 pt-3 pb-2 border-b border-white/5">
        <button @click="openRoleModal" type="button"
          :class="[
            'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition border shadow-sm',
            posService.isMerchant()
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
          ]">
          <div class="flex items-center gap-2">
            <span :class="['h-2 w-2 rounded-full', posService.isMerchant() ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-400']"></span>
            <span class="truncate">{{ posService.isMerchant() ? t('role.merchantBadge') : t('role.staffBadge') }}</span>
          </div>
          <span class="text-[10px] font-bold text-gray-300 bg-white/10 px-2 py-0.5 rounded border border-white/10 hover:text-white transition">
            {{ t('role.switchRole') }}
          </span>
        </button>
      </div>

      <nav class="flex-1 overflow-y-auto px-3 py-5 space-y-1.5">

        <!-- 1. Cashier Register -->
        <RouterLink to="/dashboard"
          :class="[
            'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
            route.path === '/dashboard' || route.path === '/dashboard/'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          ]">
          <svg class="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
          </svg>
          <span class="flex-1">{{ t('nav.register') }}</span>
          <span v-if="posState.cart.length > 0"
            class="px-2 py-0.5 rounded-full text-[10px] font-bold text-emerald-700 bg-emerald-100">
            {{ posState.cart.length }}
          </span>
        </RouterLink>

        <!-- 2. Products & Stock -->
        <RouterLink to="/dashboard/products"
          :class="[
            'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
            route.path.startsWith('/dashboard/products')
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          ]">
          <svg class="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
          </svg>
          <span class="flex-1">{{ t('nav.products') }}</span>
          <span class="text-[10px] font-bold text-white">{{ posState.products.length }}</span>
        </RouterLink>

        <!-- 3. Sales & Receipts -->
        <RouterLink to="/dashboard/orders"
          :class="[
            'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
            route.path.startsWith('/dashboard/orders')
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          ]">
          <svg class="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
          </svg>
          <span class="flex-1">{{ t('nav.sales') }}</span>
          <span class="text-[10px] font-bold text-white">{{ posState.orders.length }}</span>
        </RouterLink>

        <!-- 4. Income & Profit (Merchant / Owner only) -->
        <RouterLink v-if="posService.isMerchant()" to="/dashboard/income"
          :class="[
            'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
            route.path.startsWith('/dashboard/income')
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          ]">
          <svg class="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941" />
          </svg>
          <span class="flex-1">{{ t('nav.income') }}</span>
          <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            <svg class="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
            </svg>
            {{ t('nav.ownerOnly') }}
          </span>
        </RouterLink>

        <!-- 5. Store Settings (Merchant / Owner only) -->
        <RouterLink v-if="posService.isMerchant()" to="/dashboard/settings"
          :class="[
            'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
            route.path.startsWith('/dashboard/settings')
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          ]">
          <svg class="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
          </svg>
          <span>{{ t('nav.settings') }}</span>
        </RouterLink>

      </nav>

      <!-- Language, Theme Switcher & Cashier Profile -->
      <div class="shrink-0 border-t border-white/10 bg-gray-800 space-y-0.5">
        <!-- Language Switcher Row -->
        <div class="px-4 py-2 flex items-center justify-between border-b border-white/5">
          <span class="text-xs font-medium text-gray-400">{{ t('nav.language') }}</span>
          <LanguageToggle variant="pill" />
        </div>

        <!-- Theme Toggle Row -->
        <div class="px-4 py-2 flex items-center justify-between border-b border-white/5">
          <span class="text-xs font-medium text-gray-400">{{ t('nav.theme') }}</span>
          <ThemeToggle variant="pill" />
        </div>

        <!-- Cashier & Logout -->
        <div class="p-3.5">
          <div class="flex items-center gap-3">
            <div class="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-400 font-bold flex items-center justify-center text-xs shrink-0 border border-emerald-500/30">
              POS
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-xs font-semibold text-white truncate">{{ posState.settings.cashierName || 'Cashier' }}</p>
              <p class="text-[10px] text-emerald-400 font-medium">● {{ t('nav.stationActive') }}</p>
            </div>
            <button type="button" class="text-gray-400 hover:text-white transition p-1.5 rounded-lg hover:bg-white/5" :title="t('nav.signOut')"
              @click="handleLogout">
              <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </aside>

    <!-- MOBILE NAVBAR -->
    <header class="lg:hidden sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/10 bg-gray-800 backdrop-blur px-4">
      <div class="flex items-center gap-2.5">
        <div class="flex h-9 w-9 items-center justify-center shrink-0">
          <img :src="brandLogo" alt="POS Logo" class="h-full w-full object-contain" />
        </div>
        <span class="text-white font-bold text-sm truncate max-w-[110px]">{{ posState.settings.storeName }}</span>
      </div>

      <div class="flex items-center gap-2">
        <!-- Mobile Role Button -->
        <button @click="openRoleModal" type="button"
          :class="[
            'px-2 py-1 rounded-lg text-[11px] font-bold border transition flex items-center gap-1.5',
            posService.isMerchant()
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
          ]">
          <span :class="['h-1.5 w-1.5 rounded-full', posService.isMerchant() ? 'bg-emerald-400' : 'bg-emerald-400']"></span>
          <span>{{ posService.isMerchant() ? t('role.merchant') : t('role.staff') }}</span>
        </button>
        <LanguageToggle variant="compact" />
        <ThemeToggle variant="icon" />
        <button @click="mobileMenuOpen = !mobileMenuOpen" class="p-2 text-gray-300 hover:text-white">
          <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
          </svg>
        </button>
      </div>
    </header>

    <!-- MOBILE MENU DRAWER -->
    <div v-if="mobileMenuOpen" class="lg:hidden fixed inset-0 z-40 bg-gray-900/80 backdrop-blur-sm p-4 flex flex-col">
      <div class="flex justify-end">
        <button @click="mobileMenuOpen = false" class="p-2 text-gray-400 hover:text-white">✕</button>
      </div>
      <div class="flex flex-col gap-2 mt-4">
        <!-- Role Switcher in Mobile Drawer -->
        <div class="flex items-center justify-between p-3 rounded-xl bg-gray-900 border border-white/10 mb-1">
          <div class="flex items-center gap-2">
            <span :class="['h-2 w-2 rounded-full', posService.isMerchant() ? 'bg-emerald-400' : 'bg-emerald-400']"></span>
            <span class="text-xs font-bold text-white">{{ posService.isMerchant() ? t('role.merchantBadge') : t('role.staffBadge') }}</span>
          </div>
          <button @click="openRoleModal" type="button" class="text-xs px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition">
            {{ t('role.switchRole') }}
          </button>
        </div>

        <!-- Language Preference inside Mobile Drawer -->
        <div class="flex items-center justify-between p-3 rounded-xl bg-gray-900 border border-white/10 mb-1">
          <span class="text-xs font-semibold text-gray-300">{{ t('nav.language') }}</span>
          <LanguageToggle variant="pill" />
        </div>
        <!-- Theme Preference inside Mobile Drawer -->
        <div class="flex items-center justify-between p-3 rounded-xl bg-gray-900 border border-white/10 mb-1">
          <span class="text-xs font-semibold text-gray-300">{{ t('nav.theme') }}</span>
          <ThemeToggle variant="pill" />
        </div>

        <RouterLink @click="mobileMenuOpen = false" to="/dashboard"
          class="flex items-center gap-3 p-3 rounded-xl bg-gray-900 text-white font-semibold hover:bg-gray-700 transition">
          <svg class="h-5 w-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
          </svg>
          <span>{{ t('nav.register') }}</span>
        </RouterLink>

        <RouterLink @click="mobileMenuOpen = false" to="/dashboard/products"
          class="flex items-center gap-3 p-3 rounded-xl bg-gray-900 text-white font-semibold hover:bg-gray-700 transition">
          <svg class="h-5 w-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
          </svg>
          <span>{{ t('nav.products') }}</span>
        </RouterLink>

        <RouterLink @click="mobileMenuOpen = false" to="/dashboard/orders"
          class="flex items-center gap-3 p-3 rounded-xl bg-gray-900 text-white font-semibold hover:bg-gray-700 transition">
          <svg class="h-5 w-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
          </svg>
          <span>{{ t('nav.sales') }}</span>
        </RouterLink>

        <!-- Income: Merchant only -->
        <RouterLink v-if="posService.isMerchant()" @click="mobileMenuOpen = false" to="/dashboard/income"
          class="flex items-center justify-between p-3 rounded-xl bg-gray-900 text-white font-semibold hover:bg-gray-700 transition">
          <div class="flex items-center gap-3">
            <svg class="h-5 w-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941" />
            </svg>
            <span>{{ t('nav.income') }}</span>
          </div>
          <span class="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">{{ t('nav.ownerOnly') }}</span>
        </RouterLink>

        <!-- Settings: Merchant only -->
        <RouterLink v-if="posService.isMerchant()" @click="mobileMenuOpen = false" to="/dashboard/settings"
          class="flex items-center gap-3 p-3 rounded-xl bg-gray-900 text-white font-semibold hover:bg-gray-700 transition">
          <svg class="h-5 w-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
          </svg>
          <span>{{ t('nav.settings') }}</span>
        </RouterLink>

        <button @click="handleLogout" class="p-3 rounded-xl bg-red-600/10 text-red-400 font-bold border border-red-500/30 mt-4">
          {{ t('nav.signOut') }}
        </button>
      </div>
    </div>

    <!-- MAIN POS SCREEN -->
    <main class="flex-1 min-w-0 lg:pl-64 overflow-x-hidden min-h-screen relative">
      <!-- Quick Role Toast Notification -->
      <transition enter-active-class="transition duration-300 ease-out"
        enter-from-class="transform -translate-y-4 opacity-0"
        enter-to-class="transform translate-y-0 opacity-100"
        leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0 opacity-100"
        leave-to-class="transform -translate-y-4 opacity-0">
        <div v-if="switchToast"
          class="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-gray-900 text-white border border-emerald-500/30 shadow-2xl text-xs font-medium">
          <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
          <span>{{ switchToast }}</span>
        </div>
      </transition>

      <router-view />
    </main>

    <!-- ROLE SWITCHER MODAL -->
    <div v-if="showRoleModal" role="dialog" aria-modal="true"
      @click.self="showRoleModal = false" @keydown.esc="showRoleModal = false"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div class="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-6 space-y-4">

        <!-- Header -->
        <div class="flex items-center justify-between pb-3 border-b border-white/10">
          <div class="flex items-center gap-2">
            <span :class="['h-3 w-3 rounded-full', posService.isMerchant() ? 'bg-emerald-400' : 'bg-emerald-400']"></span>
            <h3 class="text-base font-bold text-white">{{ t('role.switchRole') }}</h3>
          </div>
          <button @click="showRoleModal = false" class="text-gray-400 hover:text-white p-1">✕</button>
        </div>

        <!-- Mode Status Box -->
        <div class="p-3.5 rounded-xl bg-gray-800/80 border border-white/5 space-y-1.5">
          <p class="text-xs text-gray-400">{{ t('role.activeRole') }}:</p>
          <div class="flex items-center gap-2">
            <span :class="['px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider', posService.isMerchant() ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30']">
              {{ posService.isMerchant() ? t('role.merchantBadge') : t('role.staffBadge') }}
            </span>
          </div>
          <p class="text-[11px] text-gray-400 pt-1">
            {{ posService.isMerchant() ? t('role.merchantDesc') : t('role.staffDesc') }}
          </p>
        </div>

        <!-- If currently Merchant -> Button to switch to Staff Mode -->
        <div v-if="posService.isMerchant()" class="space-y-3 pt-1">
          <p class="text-xs text-gray-300">
            {{ t('role.lockNotice') }}
          </p>
          <button @click="handleSwitchToStaff" type="button"
            class="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-xs shadow-lg shadow-emerald-600/25 transition flex items-center justify-center gap-2">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
            </svg>
            {{ t('role.switchToStaffBtn') }}
          </button>
        </div>

        <!-- If currently Staff & OAuth account has not created a PIN yet -> One-time PIN Creation -->
        <div v-else-if="posState.settings.needsPinSetup" class="space-y-4 pt-1">
          <p class="text-xs text-gray-300">
            {{ currentLocale === 'km'
              ? 'អ្នកបានចូលតាម Google/Facebook។ សូមបង្កើតលេខកូដ PIN ម្ចាស់ហាង (៤-៦ ខ្ទង់) ជាលើកដំបូង៖'
              : 'You signed in with Google/Facebook. Create your 4–6 digit Merchant PIN (one-time setup):' }}
          </p>

          <form @submit.prevent="handleSetupInitialPin" autocomplete="off" class="space-y-3">
            <div>
              <label class="block text-[11px] font-medium text-gray-400 mb-1">
                {{ currentLocale === 'km' ? 'លេខកូដ PIN ថ្មី (៤-៦ ខ្ទង់)' : 'New Merchant PIN (4–6 digits)' }}
              </label>
              <input ref="pinInputRef" v-model="pinInput" type="text" name="pos-setup-pin" maxlength="6" inputmode="numeric"
                autocomplete="one-time-code" data-lpignore="true" data-form-type="other" placeholder="••••"
                style="-webkit-text-security: disc;"
                class="w-full px-3.5 py-2.5 rounded-xl bg-gray-800 text-white text-center tracking-widest text-xl font-mono ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>

            <div>
              <label class="block text-[11px] font-medium text-gray-400 mb-1">
                {{ currentLocale === 'km' ? 'បញ្ជាក់លេខកូដ PIN' : 'Confirm Merchant PIN' }}
              </label>
              <input v-model="setupPinConfirm" type="text" name="pos-setup-pin-confirm" maxlength="6" inputmode="numeric"
                autocomplete="one-time-code" data-lpignore="true" data-form-type="other" placeholder="••••"
                style="-webkit-text-security: disc;"
                class="w-full px-3.5 py-2.5 rounded-xl bg-gray-800 text-white text-center tracking-widest text-xl font-mono ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>

            <p v-if="pinError" class="text-xs text-red-400 text-center font-medium">{{ pinError }}</p>

            <button type="submit" :disabled="isVerifyingPin"
              class="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs shadow-lg shadow-emerald-600/25 transition flex items-center justify-center gap-2">
              <span v-if="isVerifyingPin" class="h-4 w-4 rounded-full border-2 border-white/20 border-t-white animate-spin"></span>
              <span>{{ isVerifyingPin
                ? (currentLocale === 'km' ? 'កំពុងរក្សាទុក...' : 'Saving...')
                : (currentLocale === 'km' ? 'បង្កើត PIN និងបើកសិទ្ធិម្ចាស់ហាង' : 'Create PIN & Unlock Merchant') }}</span>
            </button>
          </form>
        </div>

        <!-- If currently Staff -> Enter PIN to unlock Merchant Mode -->
        <div v-else class="space-y-4 pt-1">
          <p class="text-xs text-gray-300">
            {{ t('role.enterPinPrompt') }}
          </p>

          <form @submit.prevent="handleSwitchToMerchant" autocomplete="off" class="space-y-1.5">
            <input ref="pinInputRef" v-model="pinInput" type="text" name="pos-merchant-pin" maxlength="6" inputmode="numeric"
              autocomplete="one-time-code" data-lpignore="true" data-form-type="other" placeholder="••••"
              style="-webkit-text-security: disc;"
              class="w-full px-3.5 py-3 rounded-xl bg-gray-800 text-white text-center tracking-widest text-xl font-mono ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            <p v-if="pinError" class="text-xs text-red-400 text-center font-medium">{{ pinError }}</p>
          </form>

          <button @click="handleSwitchToMerchant" :disabled="isVerifyingPin" type="button"
            class="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs shadow-lg shadow-emerald-600/25 transition flex items-center justify-center gap-2">
            <svg v-if="!isVerifyingPin" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
            </svg>
            <span v-if="isVerifyingPin" class="h-4 w-4 rounded-full border-2 border-white/20 border-t-white animate-spin"></span>
            {{ isVerifyingPin ? (currentLocale === 'km' ? 'កំពុងផ្ទៀង ផ្ទាត់...' : 'Verifying...') : t('role.unlockBtn') }}
          </button>
        </div>

      </div>
    </div>

  </div>
</template>