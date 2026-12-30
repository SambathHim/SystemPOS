<script setup>
import { ref, computed } from 'vue'
import { posState, posService } from '@/utils/posStorage'
import { t, currentLocale } from '@/utils/i18n'
import ThemeToggle from '@/components/ThemeToggle.vue'
import LanguageToggle from '@/components/LanguageToggle.vue'

const settingsForm = ref({
  storeName: posState.settings.storeName,
  branch: posState.settings.branch,
  address: posState.settings.address,
  phone: posState.settings.phone,
  currency: posState.settings.currency,
  taxRate: posState.settings.taxRate,
  cashierName: posState.settings.cashierName,
  receiptFooter: posState.settings.receiptFooter,
  khqrBakongAccount: posState.settings.khqrBakongAccount || '',
  khqrBakongAccountKhr: posState.settings.khqrBakongAccountKhr || '',
  khqrMerchantName: posState.settings.khqrMerchantName || '',
  khqrMerchantCity: posState.settings.khqrMerchantCity || 'Phnom Penh',
  khqrBank: posState.settings.khqrBank || 'BAKONG',
  khrExchangeRate: posState.settings.khrExchangeRate || 4100,
  defaultPaymentCurrency: posState.settings.defaultPaymentCurrency || 'USD'
})

const saveSuccess = ref(false)
const activeTab = ref('profile')

const settingsTabs = computed(() => [
  { id: 'profile', label: t('settings.storeProfile') },
  { id: 'currency', label: t('settings.currencySettings') },
  { id: 'khqr', label: t('settings.khqrSection') },
  { id: 'receipt', label: currentLocale.value === 'km' ? 'វិក្កយបត្រ (Receipt)' : 'Thermal Receipt' },
  { id: 'security', label: t('role.merchantPinSetting') },
  { id: 'appearance', label: currentLocale.value === 'km' ? 'ពណ៌ផ្ទៃ POS' : 'Appearance & Theme' }
])

// Secure PIN Change State (Current PIN is never shown on screen)
const showChangePinModal = ref(false)
const changePinPassword = ref('')
const changePinNew = ref('')
const changePinConfirm = ref('')
const changePinError = ref('')
const changePinSuccess = ref(false)
const isSubmittingChangePin = ref(false)

async function handleChangePinSubmit() {
  changePinError.value = ''
  changePinSuccess.value = false

  if (!changePinPassword.value) {
    changePinError.value = currentLocale.value === 'km' 
      ? 'សូមបញ្ចូលពាក្យសម្ងាត់គណនីម្ចាស់ហាង' 
      : 'Please enter your owner account password'
    return
  }

  const cleanPin = String(changePinNew.value || '').trim()
  if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 6 || !/^\d+$/.test(cleanPin)) {
    changePinError.value = currentLocale.value === 'km'
      ? 'លេខកូដ PIN ត្រូវមានពី ៤ ទៅ ៦ ខ្ទង់ (លេខសុទ្ធ)'
      : 'PIN must be between 4 and 6 numeric digits'
    return
  }

  if (cleanPin !== String(changePinConfirm.value || '').trim()) {
    changePinError.value = currentLocale.value === 'km'
      ? 'លេខកូដ PIN ថ្មីទាំងពីរមិនដូចគ្នាទេ'
      : 'New PINs do not match'
    return
  }

  isSubmittingChangePin.value = true
  try {
    const res = await posService.resetOwnerPin(cleanPin, changePinPassword.value)
    if (res.success) {
      changePinSuccess.value = true
      changePinPassword.value = ''
      changePinNew.value = ''
      changePinConfirm.value = ''
      setTimeout(() => {
        showChangePinModal.value = false
        changePinSuccess.value = false
      }, 1500)
    } else {
      changePinError.value = res.message || (currentLocale.value === 'km' ? 'ពាក្យសម្ងាត់មិនត្រឹមត្រូវ' : 'Incorrect owner account password')
    }
  } catch (err) {
    changePinError.value = err.response?.data?.message || err.message || 'Failed to update PIN'
  } finally {
    isSubmittingChangePin.value = false
  }
}

function handleSave() {
  posService.updateSettings({
    ...settingsForm.value,
    taxRate: parseFloat(settingsForm.value.taxRate) || 0,
    khrExchangeRate: parseFloat(settingsForm.value.khrExchangeRate) || 4100
  })
  saveSuccess.value = true
  setTimeout(() => {
    saveSuccess.value = false
  }, 3000)
}

function handleResetDefaults() {
  const confirmMsg = currentLocale.value === 'km'
    ? 'តើអ្នកពិតជាចង់កំណត់ទំនិញ ការលក់ និងការកំណត់ទាំងអស់ទៅជាទិន្នន័យគំរូដើមវិញមែនទេ? ទំនិញដែលបានបញ្ចូលដោយខ្លួនឯងនឹងត្រូវលុបជំនួស។'
    : 'Are you sure you want to reset all products, orders, and settings to the default sample mart state? All custom added items will be replaced.'
  if (confirm(confirmMsg)) {
    posService.resetToDefaults()
    settingsForm.value = { ...posState.settings }
    alert(currentLocale.value === 'km' ? 'បានកំណត់ទិន្នន័យគំរូដើមដោយជោគជ័យ!' : 'System reset to default mart catalog successfully!')
  }
}
</script>

<template>
  <div class="min-h-screen bg-gray-800 p-6 space-y-6">

    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('settings.title') }}</h1>
        <p class="text-sm text-gray-400 mt-1">{{ t('settings.subtitle') }}</p>
      </div>

      <div class="flex items-center gap-3">
        <!-- Language Switcher Pill -->
        <LanguageToggle variant="pill" />

        <button @click="handleResetDefaults"
          class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/20 text-xs font-semibold transition">
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
          </svg>
          {{ currentLocale === 'km' ? 'កំណត់ទិន្នន័យគំរូឡើងវិញ' : 'Reset to Sample Mart Data' }}
        </button>
      </div>
    </div>

    <!-- Success notification -->
    <div v-if="saveSuccess"
      class="flex items-center gap-2.5 rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-400 border border-emerald-500/20">
      <svg class="h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd"
          d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
          clip-rule="evenodd" />
      </svg>
      <span>{{ t('settings.saveSuccess') }}</span>
    </div>

    <!-- Two-Column Settings Layout: Left Navbar + Right Content -->
    <div class="flex flex-col lg:flex-row gap-6 items-start max-w-6xl">
      <!-- Left Settings Navbar -->
      <nav aria-label="Settings sections"
        class="w-full lg:w-64 shrink-0 flex flex-row lg:flex-col flex-wrap gap-2 p-2.5 rounded-2xl bg-gray-900 border border-white/10">
        <button v-for="tab in settingsTabs" :key="tab.id" type="button" @click="activeTab = tab.id"
          :class="[
            'lg:w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-between gap-2 border text-left',
            activeTab === tab.id
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
              : 'bg-gray-800/60 text-gray-300 border-white/10 hover:text-white hover:bg-white/5 hover:border-white/20'
          ]">
          <span class="truncate">{{ tab.label }}</span>
          <span v-if="tab.id === 'khqr'"
            :class="['px-1.5 py-0.5 rounded text-[9px] font-black tracking-wider shrink-0', activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-[#E1251B] text-white']">
            KHQR
          </span>
        </button>
      </nav>

      <!-- Right Settings Content Card -->
      <div class="flex-1 min-w-0 w-full bg-gray-800 border border-white/10 rounded-2xl p-6 shadow-xl">
      <form @submit.prevent="handleSave" class="space-y-6">

        <!-- Store Identity Section -->
        <div v-show="activeTab === 'profile'">
          <h2 class="text-base font-bold text-white mb-1">{{ t('settings.storeProfile') }}</h2>
          <p class="text-xs text-gray-400 mb-4">{{ currentLocale === 'km' ? 'ព័ត៌មាននេះបង្ហាញនៅលើក្បាលវិក្កយបត្រ និងក្បាលទំព័រប្រព័ន្ធ។' : 'This information appears at the top of your receipts and system header.' }}</p>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.storeName') }} *</label>
              <input v-model="settingsForm.storeName" type="text" required
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.branch') }}</label>
              <input v-model="settingsForm.branch" type="text"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.address') }}</label>
              <input v-model="settingsForm.address" type="text"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.phone') }}</label>
              <input v-model="settingsForm.phone" type="text"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>
          </div>
        </div>

        <!-- POS Configuration Section -->
        <div v-show="activeTab === 'currency'">
          <h2 class="text-base font-bold text-white mb-1">{{ t('settings.currencySettings') }}</h2>
          <p class="text-xs text-gray-400 mb-4">{{ currentLocale === 'km' ? 'គ្រប់គ្រងទម្រង់រូបិយប័ណ្ណ និងការគណនាពន្ធដោយស្វ័យប្រវត្តិ។' : 'Control currency formatting and automatic tax calculation for cashiers.' }}</p>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.currencySymbol') }}</label>
              <select v-model="settingsForm.currency"
                class="w-full rounded-xl bg-gray-800 px-3 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none">
                <option value="$">$ (USD)</option>
                <option value="៛">៛ (KHR - Riel)</option>
                <option value="฿">฿ (THB - Baht)</option>
                <option value="€">€ (EUR)</option>
                <option value="£">£ (GBP)</option>
                <option value="¥">¥ (JPY / CNY)</option>
                <option value="₹">₹ (INR)</option>
                <option value="₱">₱ (PHP)</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.taxRate') }}</label>
              <input v-model="settingsForm.taxRate" type="number" step="0.1" min="0" max="100"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.cashierName') }}</label>
              <input v-model="settingsForm.cashierName" type="text"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>
          </div>
        </div>

        <!-- Bakong KHQR Client Payment Settings -->
        <div v-show="activeTab === 'khqr'">
          <div class="flex items-center justify-between mb-1">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded text-[10px] font-black bg-[#E1251B] text-white tracking-wider">KHQR</span>
              <h2 class="text-base font-bold text-white">{{ t('settings.khqrSection') }}</h2>
            </div>
            <span class="text-[11px] text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20 font-medium">
              {{ currentLocale === 'km' ? 'គណនី QR ផ្ទាល់ខ្លួនរបស់ហាង' : 'Per-Store Dedicated QR' }}
            </span>
          </div>
          <p class="text-xs text-gray-400 mb-4">
            {{ t('settings.khqrDesc') }}
          </p>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">
                {{ t('settings.bakongAccount') }} (USD $) *
              </label>
              <input v-model="settingsForm.khqrBakongAccount" type="text"
                placeholder="e.g. 003277594 or your_store@aba"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-[#E1251B] outline-none placeholder:text-gray-500 font-mono" />
              <p class="text-[10px] text-gray-400 mt-1">
                {{ currentLocale === 'km' ? 'គណនីដុល្លារ ($ USD) ឬ Bakong ID មេ។' : 'Primary USD ($) account number or Bakong ID.' }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">
                {{ currentLocale === 'km' ? 'លេខគណនីប្រាក់រៀល (KHR ៛) - បើមាន' : 'KHR Account / Bakong ID (៛ Riel - Optional)' }}
              </label>
              <input v-model="settingsForm.khqrBakongAccountKhr" type="text"
                placeholder="e.g. 003277595 or store_khr@aba"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-[#E1251B] outline-none placeholder:text-gray-500 font-mono" />
              <p class="text-[10px] text-gray-400 mt-1">
                {{ currentLocale === 'km' ? 'ប្រើសម្រាប់ស្កេនបង់ជាប្រាក់រៀល (៛)។ បើទុកទំនេរ នឹងប្រើគណនីខាងលើជំនួស។' : 'Used when checkout currency is KHR (៛). Leave blank to use the primary ID.' }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.merchantName') }}</label>
              <input v-model="settingsForm.khqrMerchantName" type="text"
                :placeholder="settingsForm.storeName || 'e.g. City Express Mart'"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
              <p class="text-[10px] text-gray-400 mt-1">{{ currentLocale === 'km' ? 'ឈ្មោះដែលបង្ហាញលើអេក្រង់ទូរស័ព្ទរបស់អតិថិជនពេលស្កេន។' : 'Name displayed on customer phone app when scanning.' }}</p>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.merchantCity') }}</label>
              <input v-model="settingsForm.khqrMerchantCity" type="text"
                placeholder="Phnom Penh"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.acquiringBank') }}</label>
              <select v-model="settingsForm.khqrBank"
                class="w-full rounded-xl bg-gray-800 px-3 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none">
                <option value="BAKONG">National Bank (Bakong)</option>
                <option value="ABA">ABA Bank</option>
                <option value="ACLEDA">ACLEDA Bank</option>
                <option value="WING">Wing Bank</option>
                <option value="CANADIA">Canadia Bank</option>
                <option value="SATHAPANA">Sathapana Bank</option>
                <option value="CHIPMONG">Chip Mong Bank</option>
                <option value="OTHER">Other Bank</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.exchangeRateLabel') }}</label>
              <div class="relative">
                <input v-model="settingsForm.khrExchangeRate" type="number" step="10" min="1000" max="10000"
                  class="w-full rounded-xl bg-gray-800 pl-3.5 pr-14 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none font-bold" />
                <span class="absolute inset-y-0 right-0 pr-3.5 flex items-center text-xs font-semibold text-gray-400 pointer-events-none">
                  ៛ / $1
                </span>
              </div>
              <p class="text-[10px] text-gray-400 mt-1">{{ currentLocale === 'km' ? 'អត្រាប្តូរប្រាក់សម្រាប់គណនាប្រាក់ដុល្លារ និងរៀល។' : 'Exchange rate used to convert totals when toggling between USD and Khmer Riel.' }}</p>
            </div>

            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.defaultCurrency') }}</label>
              <select v-model="settingsForm.defaultPaymentCurrency"
                class="w-full rounded-xl bg-gray-800 px-3 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none">
                <option value="USD">{{ t('common.usd') }}</option>
                <option value="KHR">{{ t('common.khr') }}</option>
              </select>
              <p class="text-[10px] text-gray-400 mt-1">{{ currentLocale === 'km' ? 'អ្នកគិតលុយក៏អាចចុចប្តូររវាង $ និង ៛ ភ្លាមៗនៅលើបញ្ជរផងដែរ។' : 'Cashiers can also click to switch between USD and KHR in real time at checkout.' }}</p>
            </div>
          </div>
        </div>

        <!-- Thermal Receipt Customization -->
        <div v-show="activeTab === 'receipt'">
          <h2 class="text-base font-bold text-white mb-1">{{ currentLocale === 'km' ? 'ការកំណត់វិក្កយបត្រកម្តៅ (Thermal)' : 'Thermal Receipt Customization' }}</h2>
          <p class="text-xs text-gray-400 mb-4">{{ currentLocale === 'km' ? 'កំណត់សារដែលត្រូវបោះពុម្ពនៅផ្នែកខាងក្រោមនៃវិក្កយបត្ររបស់អតិថិជន។' : 'Customize the message printed at the bottom of customer receipts.' }}</p>

          <div>
            <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('settings.receiptFooter') }}</label>
            <textarea v-model="settingsForm.receiptFooter" rows="3"
              class="w-full rounded-xl bg-gray-800 p-3 text-xs text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none mt-1"></textarea>
          </div>
        </div>

        <!-- Merchant Security PIN (Protected: Current PIN is never exposed on screen) -->
        <div v-show="activeTab === 'security'">
          <div class="flex items-center justify-between mb-1">
            <div class="flex items-center gap-2">
              <span class="p-1 rounded bg-emerald-500/20 text-emerald-400">
                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
                </svg>
              </span>
              <h2 class="text-base font-bold text-white">{{ t('role.merchantPinSetting') }}</h2>
            </div>
            <span class="text-[11px] text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full font-bold border border-emerald-500/20">
              {{ currentLocale === 'km' ? 'ការពារសុវត្ថិភាព' : 'Protected' }}
            </span>
          </div>
          <p class="text-xs text-gray-400 mb-3">{{ t('role.merchantPinDesc') }}</p>

          <!-- Hidden / Protected Status Card: No cashier can see the PIN! -->
          <div class="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-gray-900 border border-white/10 max-w-md">
            <div class="flex items-center gap-3">
              <div class="h-8 w-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
                </svg>
              </div>
              <div>
                <p class="text-xs font-semibold text-white">{{ currentLocale === 'km' ? 'លេខកូដសម្ងាត់បច្ចុប្បន្ន' : 'Current Security PIN' }}</p>
                <p class="text-xs font-mono tracking-widest text-emerald-400 font-bold">● ● ● ● ● ●</p>
              </div>
            </div>
            <button type="button" @click="showChangePinModal = true"
              class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition">
              {{ currentLocale === 'km' ? 'ប្តូរលេខកូដ PIN' : 'Change PIN' }}
            </button>
          </div>
          <p class="text-[10px] text-gray-400 mt-2 max-w-md">
            {{ currentLocale === 'km'
              ? 'សម្រាប់សុវត្ថិភាព លេខកូដ PIN មិនត្រូវបានបង្ហាញលើអេក្រង់ឡើយ។ មានតែម្ចាស់ហាងដែលមានពាក្យសម្ងាត់គណនីប៉ុណ្ណោះដែលអាចប្តូរ PIN បាន។'
              : 'For security, your PIN is never displayed on screen. Only the account owner with the master login password can change the PIN.' }}
          </p>
        </div>

        <!-- Appearance & Theme Section -->
        <div v-show="activeTab === 'appearance'">
          <h2 class="text-base font-bold text-white mb-1">{{ currentLocale === 'km' ? 'ពណ៌ផ្ទៃប្រព័ន្ធ POS (Theme)' : 'Appearance & POS Theme' }}</h2>
          <p class="text-xs text-gray-400 mb-4">{{ currentLocale === 'km' ? 'ជ្រើសរើសរចនាប័ទ្មពណ៌ដែលអ្នកពេញចិត្ត។ ផ្ទៃភ្លឺងាយស្រួលមើលពេលថ្ងៃ ចំណែកផ្ទៃងងឹតជួយកាត់បន្ថយភាពនឿយហត់ភ្នែកពេលយប់។' : 'Select your preferred color theme. Light mode provides high contrast for bright daylight, while dark mode reduces eye fatigue in low-light environments.' }}</p>
          <ThemeToggle variant="card" />
        </div>

        <!-- Submit Button -->
        <div v-show="['profile', 'currency', 'khqr', 'receipt'].includes(activeTab)" class="border-t border-white/10 pt-4 flex justify-end">
          <button type="submit"
            class="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-sm shadow-lg shadow-emerald-600/25 transition">
            {{ t('settings.saveSettings') }}
          </button>
        </div>

      </form>
      </div>
    </div>

    <!-- Developer / Technical Support Footer -->
    <footer class="max-w-6xl rounded-2xl bg-gray-900 border border-white/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <p class="text-xs font-bold text-white">
          {{ currentLocale === 'km' ? 'ត្រូវការជំនួយបច្ចេកទេស ឬការគាំទ្រ?' : 'Need Help or Technical Support?' }}
        </p>
        <p class="text-[11px] text-gray-400 mt-0.5">
          {{ currentLocale === 'km' ? 'ទាក់ទងមកកាន់អ្នកអភិវឌ្ឍន៍ប្រព័ន្ធផ្ទាល់តាមរយៈទូរស័ព្ទ ឬ Telegram។' : 'Contact system support directly via phone call or Telegram.' }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <a href="tel:0965768920"
          class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 border border-white/10 text-xs font-semibold text-white transition">
          <svg class="h-4 w-4 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" />
          </svg>
          <span class="font-mono">0965768920</span>
        </a>

        <a href="https://t.me/+855965768920" target="_blank" rel="noopener noreferrer"
          class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-500 text-xs font-semibold text-white shadow-sm transition">
          <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
          </svg>
          <span>Telegram</span>
        </a>
      </div>
    </footer>

    <!-- CHANGE SECURITY PIN MODAL (Owner Authentication Required) -->
    <div v-if="showChangePinModal" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div class="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-6 space-y-4">
        
        <div class="flex items-center justify-between pb-3 border-b border-white/10">
          <div class="flex items-center gap-2">
            <span class="h-3 w-3 rounded-full bg-emerald-400"></span>
            <h3 class="text-base font-bold text-white">{{ currentLocale === 'km' ? 'ប្តូរលេខកូដសម្ងាត់ PIN ថ្មី' : 'Change Security PIN' }}</h3>
          </div>
          <button @click="showChangePinModal = false" class="text-gray-400 hover:text-white p-1">✕</button>
        </div>

        <p class="text-xs text-gray-400 leading-relaxed">
          {{ posState.settings.isOAuthAccount
            ? (currentLocale === 'km'
                ? 'សូមបញ្ចូលលេខកូដ PIN បច្ចុប្បន្នរបស់អ្នក ដើម្បីបង្កើតលេខកូដ PIN ថ្មី។'
                : 'Enter your current Merchant PIN to verify ownership before setting a new PIN.')
            : (currentLocale === 'km'
                ? 'ដើម្បីសុវត្ថិភាព សូមបញ្ចូលពាក្យសម្ងាត់គណនីរបស់អ្នកដើម្បីបញ្ជាក់អត្តសញ្ញាណជាម្ចាស់ហាង រួចបង្កើតលេខកូដ PIN ថ្មី។'
                : 'For security, enter your account login password to verify ownership before setting a new PIN.') }}
        </p>

        <form @submit.prevent="handleChangePinSubmit" class="space-y-3 pt-1">
          <div>
            <label class="block text-xs font-medium text-gray-300 mb-1">
              {{ posState.settings.isOAuthAccount
                ? (currentLocale === 'km' ? 'លេខកូដ PIN បច្ចុប្បន្ន' : 'Current Merchant PIN')
                : (currentLocale === 'km' ? 'ពាក្យសម្ងាត់គណនី (Login Password)' : 'Owner Account Password') }} *
            </label>
            <input v-model="changePinPassword" type="password" required
              :autocomplete="posState.settings.isOAuthAccount ? 'one-time-code' : 'current-password'"
              :inputmode="posState.settings.isOAuthAccount ? 'numeric' : 'text'"
              placeholder="••••••••"
              class="w-full px-3 py-2 rounded-xl bg-gray-800 text-white text-sm ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
          </div>

          <div>
            <label class="block text-xs font-medium text-gray-300 mb-1">
              {{ currentLocale === 'km' ? 'លេខកូដ PIN ថ្មី (៤-៦ ខ្ទង់)' : 'New PIN (4-6 digits)' }} *
            </label>
            <input v-model="changePinNew" type="password" maxlength="6" inputmode="numeric" required
              placeholder="••••"
              class="w-full px-3 py-2 rounded-xl bg-gray-800 text-white text-sm font-mono tracking-widest ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none text-center" />
          </div>

          <div>
            <label class="block text-xs font-medium text-gray-300 mb-1">
              {{ currentLocale === 'km' ? 'បញ្ជាក់លេខកូដ PIN ថ្មី' : 'Confirm New PIN' }} *
            </label>
            <input v-model="changePinConfirm" type="password" maxlength="6" inputmode="numeric" required
              placeholder="••••"
              class="w-full px-3 py-2 rounded-xl bg-gray-800 text-white text-sm font-mono tracking-widest ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none text-center" />
          </div>

          <p v-if="changePinError" class="text-xs text-red-400 font-medium text-center pt-1">{{ changePinError }}</p>
          <p v-if="changePinSuccess" class="text-xs text-emerald-400 font-medium text-center pt-1">
            {{ currentLocale === 'km' ? '✓ បានផ្លាស់ប្តូរលេខកូដ PIN ដោយជោគជ័យ!' : '✓ PIN updated successfully!' }}
          </p>

          <div class="pt-3 flex gap-2">
            <button type="button" @click="showChangePinModal = false"
              class="flex-1 py-2.5 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-semibold transition">
              {{ t('common.cancel') }}
            </button>
            <button type="submit" :disabled="isSubmittingChangePin"
              class="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-emerald-600/25 transition flex items-center justify-center gap-1.5">
              <span v-if="isSubmittingChangePin" class="h-3.5 w-3.5 rounded-full border-2 border-white/20 border-t-white animate-spin"></span>
              <span>{{ isSubmittingChangePin ? (currentLocale === 'km' ? 'កំពុងរក្សាទុក...' : 'Saving...') : (currentLocale === 'km' ? 'រក្សាទុក PIN ថ្មី' : 'Save New PIN') }}</span>
            </button>
          </div>
        </form>

      </div>
    </div>

  </div>
</template>
