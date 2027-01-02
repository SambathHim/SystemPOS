<script setup>
import { ref, computed } from 'vue'
import { posState, posService } from '@/utils/posStorage'
import { downloadCsvFile } from '@/utils/csvExport'
import { t, currentLocale, formatCurrency } from '@/utils/i18n'
import LanguageToggle from '@/components/LanguageToggle.vue'

// Filter & Search
const searchQuery = ref('')
const selectedCategory = ref('All')
const filterLowStock = ref(false)
const selectedIds = ref([])
const isBulkDeleting = ref(false)

// Modals
const showAddModal = ref(false)
const showEditModal = ref(false)
const editingProduct = ref(null)

// Image input mode: 'upload' | 'url' | 'presets'
const imageInputMode = ref('upload')

// Form state
const formData = ref({
  name: '',
  category: 'Beverages',
  newCategory: '',
  price: '',
  cost: '',
  stock: 20,
  barcode: '',
  image: ''
})

// Sample Quick Presets for Marts
const PRESET_IMAGES = [
  { label: 'Soda / Cola', url: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=300&auto=format&fit=crop&q=80' },
  { label: 'Energy Drink', url: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=300&auto=format&fit=crop&q=80' },
  { label: 'Chips / Snacks', url: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=300&auto=format&fit=crop&q=80' },
  { label: 'Biscuits / Cookies', url: 'https://images.unsplash.com/photo-1582293041079-7814c2f12063?w=300&auto=format&fit=crop&q=80' },
  { label: 'Fresh Milk', url: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=300&auto=format&fit=crop&q=80' },
  { label: 'Bread / Bakery', url: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&auto=format&fit=crop&q=80' },
  { label: 'Ramen / Noodles', url: 'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=300&auto=format&fit=crop&q=80' },
  { label: 'Fruit / Apples', url: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=300&auto=format&fit=crop&q=80' },
  { label: 'Coffee / Tea', url: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&auto=format&fit=crop&q=80' },
  { label: 'Water Bottle', url: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=300&auto=format&fit=crop&q=80' }
]

// Computed
const categories = computed(() => {
  const set = new Set(posState.products.map(p => p.category).filter(Boolean))
  return Array.from(set)
})

const filteredProducts = computed(() => {
  return posState.products.filter(p => {
    const matchesCat = selectedCategory.value === 'All' || p.category === selectedCategory.value
    const query = searchQuery.value.trim().toLowerCase()
    const matchesSearch = !query ||
      p.name.toLowerCase().includes(query) ||
      (p.barcode && p.barcode.includes(query)) ||
      (p.category && p.category.toLowerCase().includes(query))
    const matchesLowStock = !filterLowStock.value || p.stock <= 10
    return matchesCat && matchesSearch && matchesLowStock
  })
})

const totalInventoryValue = computed(() => {
  return posState.products.reduce((sum, p) => sum + (p.price * p.stock), 0)
})

const totalUnitsCount = computed(() => {
  return posState.products.reduce((sum, p) => sum + p.stock, 0)
})

const allFilteredSelected = computed(() => {
  if (filteredProducts.value.length === 0) return false
  const selectedSet = new Set(selectedIds.value)
  return filteredProducts.value.every(p => selectedSet.has(p.id))
})

function toggleSelectAll() {
  if (allFilteredSelected.value) {
    const visibleSet = new Set(filteredProducts.value.map(p => p.id))
    selectedIds.value = selectedIds.value.filter(id => !visibleSet.has(id))
  } else {
    const merged = new Set(selectedIds.value)
    filteredProducts.value.forEach(p => merged.add(p.id))
    selectedIds.value = Array.from(merged)
  }
}

function toggleRowSelection(id) {
  const idx = selectedIds.value.indexOf(id)
  if (idx === -1) {
    selectedIds.value.push(id)
  } else {
    selectedIds.value.splice(idx, 1)
  }
}

async function handleBulkDelete() {
  const count = selectedIds.value.length
  if (count === 0) return
  const msg = currentLocale.value === 'km'
    ? `តើអ្នកពិតជាចង់លុបទំនិញចំនួន ${count} មុខដែលបានជ្រើសរើសមែនទេ?`
    : `Are you sure you want to delete ${count} selected product(s)?`
  if (!confirm(msg)) return

  isBulkDeleting.value = true
  try {
    await posService.deleteProductsBulk([...selectedIds.value])
    selectedIds.value = []
  } finally {
    isBulkDeleting.value = false
  }
}

// File Upload Handler
function handleFileUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return

  if (!file.type.startsWith('image/')) {
    alert('Please select an image file (PNG, JPG, WebP, etc.).')
    return
  }

  formData.value.imageFile = file

  const reader = new FileReader()
  reader.onload = (e) => {
    formData.value.image = e.target.result
  }
  reader.readAsDataURL(file)
}

function resetForm() {
  formData.value = {
    name: '',
    category: categories.value[0] || 'Beverages',
    newCategory: '',
    price: '',
    cost: '',
    stock: 20,
    barcode: String(Math.floor(100000000000 + Math.random() * 900000000000)),
    image: PRESET_IMAGES[0].url,
    imageFile: null
  }
  imageInputMode.value = 'upload'
}

function openAddModal() {
  resetForm()
  showAddModal.value = true
}

async function saveNewProduct() {
  if (!formData.value.name || !formData.value.price) {
    alert('Please provide product name and price.')
    return
  }

  const categoryName = formData.value.newCategory.trim() || formData.value.category

  await posService.addProduct({
    name: formData.value.name,
    category: categoryName,
    price: formData.value.price,
    cost: formData.value.cost || 0,
    stock: formData.value.stock || 0,
    barcode: formData.value.barcode,
    image: formData.value.image,
    imageFile: formData.value.imageFile
  })

  showAddModal.value = false
}

function openEditModal(product) {
  editingProduct.value = product
  formData.value = {
    name: product.name,
    category: product.category,
    newCategory: '',
    price: product.price,
    cost: product.cost || 0,
    stock: product.stock,
    barcode: product.barcode,
    image: product.image,
    imageFile: null
  }
  showEditModal.value = true
}

async function saveEditedProduct() {
  if (!formData.value.name || !formData.value.price) {
    alert('Please provide product name and price.')
    return
  }

  const categoryName = formData.value.newCategory.trim() || formData.value.category

  await posService.updateProduct(editingProduct.value.id, {
    name: formData.value.name,
    category: categoryName,
    price: formData.value.price,
    cost: formData.value.cost,
    stock: formData.value.stock,
    barcode: formData.value.barcode,
    image: formData.value.image,
    imageFile: formData.value.imageFile
  })

  showEditModal.value = false
  editingProduct.value = null
}

function deleteProduct(product) {
  const confirmMsg = currentLocale.value === 'km'
    ? `តើអ្នកពិតជាចង់លុបទំនិញ "${product.name}" មែនទេ?`
    : `Are you sure you want to delete "${product.name}"?`
  if (confirm(confirmMsg)) {
    posService.deleteProduct(product.id)
  }
}

function quickRestock(product, qty = 10) {
  posService.updateProduct(product.id, {
    stock: product.stock + qty
  })
}

function formatPrice(val) {
  return formatCurrency(val)
}
function exportInventoryCsv() {
  const headers = ['ID', 'Name', 'Category', 'Barcode', 'Price (USD)', 'Cost (USD)', 'Stock', 'Status', 'Inventory Value (USD)']
  const rows = filteredProducts.value.map(p => {
    const stock = parseInt(p.stock, 10) || 0
    const status = stock <= 0 ? 'Out of Stock' : stock <= 10 ? 'Low Stock' : 'In Stock'
    return [
      p.id || '',
      p.name || '',
      p.category || '',
      p.barcode || '',
      Number(p.price || 0).toFixed(2),
      Number(p.cost || 0).toFixed(2),
      stock,
      status,
      (Number(p.price || 0) * stock).toFixed(2)
    ]
  })
  const dateTag = new Date().toISOString().slice(0, 10)
  downloadCsvFile(`inventory-stock-${dateTag}.csv`, headers, rows)
}
</script>

<template>
  <div class="min-h-screen bg-gray-800 p-6 space-y-6">

    <!-- Header & Metric Cards -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('products.title') }}</h1>
        <p class="text-sm text-gray-400 mt-1">{{ t('products.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-3">
        <!-- Language Switcher Pill -->
        <LanguageToggle variant="pill" />

        <button type="button" @click="exportInventoryCsv" :disabled="filteredProducts.length === 0"
          class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-700 text-emerald-400 border border-emerald-500/30 font-semibold text-xs transition disabled:opacity-40">
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          <span>{{ currentLocale === 'km' ? 'ទាញយក CSV' : 'Export CSV' }}</span>
        </button>

        <button @click="openAddModal"
          class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-sm shadow-lg shadow-emerald-600/25 transition">
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          {{ t('products.addProduct') }}
        </button>
      </div>
    </div>

    <!-- Quick Stats Cards with Professional SVG Icons -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <!-- Total Products -->
      <div class="bg-gray-800 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p class="text-xs text-gray-400 font-medium">{{ currentLocale === 'km' ? 'ចំនួនមុខទំនិញសរុប' : 'Total Products' }}</p>
          <p class="text-2xl font-black text-white mt-1">{{ posState.products.length }}</p>
        </div>
        <div class="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
          </svg>
        </div>
      </div>

      <!-- Total Stock Units -->
      <div class="bg-gray-800 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p class="text-xs text-gray-400 font-medium">{{ currentLocale === 'km' ? 'ចំនួនស្តុកសរុប' : 'Total Stock Units' }}</p>
          <p class="text-2xl font-black text-white mt-1">{{ totalUnitsCount }} <span class="text-xs font-normal text-gray-400">{{ t('common.units') }}</span></p>
        </div>
        <div class="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
          </svg>
        </div>
      </div>

      <!-- Est. Inventory Value -->
      <div class="bg-gray-800 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p class="text-xs text-gray-400 font-medium">{{ currentLocale === 'km' ? 'តម្លៃស្តុកប៉ាន់ស្មាន' : 'Est. Inventory Value' }}</p>
          <p class="text-2xl font-black text-white mt-1">{{ formatPrice(totalInventoryValue) }}</p>
        </div>
        <div class="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
          </svg>
        </div>
      </div>
    </div>

    <!-- Search & Filter Controls -->
    <div class="bg-gray-800 border border-white/10 rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
      <div class="flex-1 flex gap-3">
        <!-- Search input -->
        <div class="relative flex-1">
          <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <svg class="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
            </svg>
          </div>
          <input v-model="searchQuery" type="text" :placeholder="t('products.searchPlaceholder')"
            class="w-full rounded-xl bg-gray-800 pl-9 pr-4 py-2 text-sm text-white placeholder-gray-400 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
        </div>

        <!-- Category Dropdown -->
        <select v-model="selectedCategory"
          class="rounded-xl bg-gray-800 px-3 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none">
          <option value="All">{{ t('register.allCategories') }}</option>
          <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
        </select>
      </div>

      <!-- Low Stock Toggle -->
      <label class="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300">
        <input type="checkbox" v-model="filterLowStock" class="rounded bg-gray-800 border-white/20 text-emerald-600 focus:ring-emerald-500" />
        <span>{{ currentLocale === 'km' ? 'បង្ហាញទំនិញជិតអស់ពីស្តុក (≤ 10)' : 'Show Low Stock (≤ 10)' }}</span>
      </label>
    </div>

    <!-- Bulk Selection Bar -->
    <div v-if="selectedIds.length > 0"
      class="bg-red-500/10 border border-red-500/30 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 text-xs font-semibold text-white">
        <span class="px-2 py-0.5 rounded-md bg-red-500/20 text-red-400 font-bold">{{ selectedIds.length }}</span>
        <span>{{ currentLocale === 'km' ? 'មុខទំនិញត្រូវបានជ្រើសរើស' : 'product(s) selected' }}</span>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" @click="selectedIds = []"
          class="px-3 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-gray-300 border border-white/10 transition">
          {{ currentLocale === 'km' ? 'បោះបង់ការជ្រើសរើស' : 'Clear Selection' }}
        </button>
        <button type="button" @click="handleBulkDelete" :disabled="isBulkDeleting"
          class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition">
          <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
          </svg>
          <span>{{ isBulkDeleting
            ? (currentLocale === 'km' ? 'កំពុងលុប...' : 'Deleting...')
            : (currentLocale === 'km' ? `លុបទាំងអស់ (${selectedIds.length})` : `Delete Selected (${selectedIds.length})`) }}</span>
        </button>
      </div>
    </div>

    <!-- Products Table / Catalog -->
    <div class="bg-gray-800 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm text-gray-300">
          <thead class="bg-gray-800/80 border-b border-white/10 text-xs text-gray-400 uppercase tracking-wider">
            <tr>
              <th class="py-3.5 pl-4 pr-2 w-10">
                <input type="checkbox" :checked="allFilteredSelected" @change="toggleSelectAll"
                  :title="currentLocale === 'km' ? 'ជ្រើសរើសទាំងអស់' : 'Select All'"
                  class="rounded bg-gray-800 border-white/20 text-emerald-600 focus:ring-emerald-500 cursor-pointer" />
              </th>
              <th class="py-3.5 px-4">{{ t('products.productName') }}</th>
              <th class="py-3.5 px-4">{{ t('products.category') }}</th>
              <th class="py-3.5 px-4">{{ t('products.barcode') }}</th>
              <th class="py-3.5 px-4 text-right">{{ t('products.sellingPrice') }}</th>
              <th class="py-3.5 px-4 text-right">{{ t('products.costPrice') }}</th>
              <th class="py-3.5 px-4 text-center">{{ t('products.stockLevel') }}</th>
              <th class="py-3.5 px-4 text-right">{{ t('common.actions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5">
            <tr v-if="filteredProducts.length === 0">
              <td colspan="8" class="py-12 text-center text-gray-500">
                {{ currentLocale === 'km' ? 'មិនមានទំនិញស្របតាមការស្វែងរកទេ' : 'No products found matching the criteria.' }}
              </td>
            </tr>

            <tr v-for="product in filteredProducts" :key="product.id"
              :class="['hover:bg-white/[0.02] transition', selectedIds.includes(product.id) ? 'bg-emerald-500/5' : '']">
              <!-- Select Checkbox -->
              <td class="py-3 pl-4 pr-2">
                <input type="checkbox" :checked="selectedIds.includes(product.id)" @change="toggleRowSelection(product.id)"
                  class="rounded bg-gray-800 border-white/20 text-emerald-600 focus:ring-emerald-500 cursor-pointer" />
              </td>
              <!-- Name & Image -->
              <td class="py-3 px-4">
                <div class="flex items-center gap-3">
                  <img :src="product.image" :alt="product.name"
                    class="h-10 w-10 rounded-lg object-cover bg-gray-800 shrink-0 border border-white/10"
                    @error="$event.target.src = 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300&auto=format&fit=crop&q=80'" />
                  <div>
                    <p class="font-medium text-white truncate max-w-xs">{{ product.name }}</p>
                    <p class="text-[11px] text-gray-400 font-mono">ID: {{ product.id }}</p>
                  </div>
                </div>
              </td>

              <!-- Category -->
              <td class="py-3 px-4">
                <span class="px-2 py-0.5 rounded-md bg-gray-800 text-xs text-gray-300 border border-white/10">
                  {{ product.category }}
                </span>
              </td>

              <!-- Barcode -->
              <td class="py-3 px-4 font-mono text-xs text-gray-400">
                {{ product.barcode || '—' }}
              </td>

              <!-- Price -->
              <td class="py-3 px-4 text-right font-bold text-white">
                {{ formatPrice(product.price) }}
              </td>

              <!-- Cost -->
              <td class="py-3 px-4 text-right text-gray-400 text-xs">
                {{ formatPrice(product.cost) }}
              </td>

              <!-- Stock & Restock -->
              <td class="py-3 px-4 text-center">
                <div class="flex items-center justify-center gap-2">
                  <span :class="[
                    'px-2 py-0.5 rounded-full text-xs font-bold flex items-center gap-1',
                    product.stock <= 0
                      ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                      : product.stock <= 5
                        ? 'bg-red-500/20 text-red-300 border border-red-500/40 animate-pulse'
                        : product.stock <= 10
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  ]">
                    <span v-if="product.stock <= 5" class="h-1.5 w-1.5 rounded-full bg-red-400"></span>
                    {{ product.stock }} {{ t('common.units') }}
                  </span>
                  <button @click="quickRestock(product, 10)" title="Quick Restock +10"
                    class="px-1.5 py-0.5 rounded bg-gray-800 text-[10px] text-gray-400 hover:text-white hover:bg-gray-700 transition">
                    +10
                  </button>
                </div>
              </td>

              <!-- Actions -->
              <td class="py-3 px-4 text-right">
                <div class="flex items-center justify-end gap-2">
                  <button @click="openEditModal(product)"
                    class="p-1.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white hover:bg-gray-700 transition"
                    :title="t('products.editProduct')">
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round"
                        d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
                    </svg>
                  </button>
                  <!-- Delete is restricted to Merchant only -->
                  <button v-if="posService.isMerchant()" @click="deleteProduct(product)"
                    class="p-1.5 rounded-lg bg-gray-800 text-red-400 hover:text-red-300 hover:bg-red-500/20 transition"
                    :title="t('common.delete')">
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round"
                        d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                    </svg>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ADD / EDIT PRODUCT MODAL -->
    <div v-if="showAddModal || showEditModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div class="bg-gray-800 border border-white/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">

        <!-- Modal Header -->
        <div class="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h3 class="text-base font-bold text-white">
            {{ showAddModal ? t('products.addProduct') : t('products.editProduct') }}
          </h3>
          <button @click="showAddModal = false; showEditModal = false" class="text-gray-400 hover:text-white">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Form Body -->
        <form @submit.prevent="showAddModal ? saveNewProduct() : saveEditedProduct()" class="p-6 space-y-4">

          <!-- Product Name -->
          <div>
            <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('products.productName') }} *</label>
            <input v-model="formData.name" type="text" required placeholder="e.g. Energy Drink 250ml"
              class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white placeholder-gray-500 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
          </div>

          <!-- Category Selection -->
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('products.category') }}</label>
              <select v-model="formData.category"
                class="w-full rounded-xl bg-gray-800 px-3 py-2 text-sm text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none">
                <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ currentLocale === 'km' ? 'ឬប្រភេទថ្មី' : 'Or New Category' }}</label>
              <input v-model="formData.newCategory" type="text" placeholder="e.g. Frozen Foods"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white placeholder-gray-500 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>
          </div>

          <!-- Pricing & Stock -->
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('products.sellingPrice') }} ($) *</label>
              <input v-model="formData.price" type="number" step="0.01" min="0" required placeholder="0.00"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white font-bold text-emerald-400 placeholder-gray-500 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('products.costPrice') }} ($)</label>
              <input v-model="formData.cost" type="number" step="0.01" min="0" placeholder="0.00"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white placeholder-gray-500 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('products.stockLevel') }} *</label>
              <input v-model="formData.stock" type="number" min="0" required placeholder="0"
                class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white placeholder-gray-500 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>
          </div>

          <!-- Barcode -->
          <div>
            <label class="block text-xs font-medium text-gray-300 mb-1">{{ t('products.barcode') }} / SKU</label>
            <input v-model="formData.barcode" type="text" placeholder="e.g. 8850024101124"
              class="w-full rounded-xl bg-gray-800 px-3.5 py-2 text-sm text-white font-mono placeholder-gray-500 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
          </div>

          <!-- Product Image Customization -->
          <div class="border-t border-white/10 pt-3">
            <div class="flex items-center justify-between mb-2">
              <label class="text-xs font-medium text-gray-300">{{ currentLocale === 'km' ? 'កំណត់រូបភាពទំនិញ' : 'Product Image Customization' }}</label>
              <!-- Switchers -->
              <div class="flex rounded-lg bg-gray-800 p-0.5 text-[11px] ring-1 ring-white/10">
                <button type="button" @click="imageInputMode = 'upload'" :class="[
                  'px-2 py-0.5 rounded-md font-medium transition',
                  imageInputMode === 'upload' ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:text-white'
                ]">{{ currentLocale === 'km' ? 'ផ្ទុកឡើង' : 'Upload' }}</button>
                <button type="button" @click="imageInputMode = 'url'" :class="[
                  'px-2 py-0.5 rounded-md font-medium transition',
                  imageInputMode === 'url' ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:text-white'
                ]">URL</button>
                <button type="button" @click="imageInputMode = 'presets'" :class="[
                  'px-2 py-0.5 rounded-md font-medium transition',
                  imageInputMode === 'presets' ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:text-white'
                ]">{{ currentLocale === 'km' ? 'គំរូស្រាប់' : 'Presets' }}</button>
              </div>
            </div>

            <div class="flex gap-4 items-start">
              <!-- Live Preview -->
              <div class="h-20 w-20 rounded-xl bg-gray-800 border border-white/10 overflow-hidden shrink-0 relative">
                <img v-if="formData.image" :src="formData.image" alt="Preview"
                  class="w-full h-full object-cover"
                  @error="$event.target.src = 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300&auto=format&fit=crop&q=80'" />
                <div v-else class="flex items-center justify-center h-full text-xs text-gray-500">{{ currentLocale === 'km' ? 'គ្មានរូប' : 'No Image' }}</div>
              </div>

              <!-- Mode 1: File Upload -->
              <div v-if="imageInputMode === 'upload'" class="flex-1 space-y-1">
                <label class="block text-[11px] text-gray-400">{{ currentLocale === 'km' ? 'ជ្រើសរើសរូបភាពពីឧបករណ៍របស់អ្នក:' : 'Choose photo from your device:' }}</label>
                <input type="file" accept="image/*" @change="handleFileUpload"
                  class="block w-full text-xs text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-600 file:text-white hover:file:bg-emerald-500 file:cursor-pointer" />
                <p class="text-[10px] text-gray-500">{{ currentLocale === 'km' ? 'រក្សាទុកក្នុងអង្គចងចាំកម្មវិធីរុករករបស់អ្នក។' : 'Saved directly to your browser memory.' }}</p>
              </div>

              <!-- Mode 2: Direct URL -->
              <div v-else-if="imageInputMode === 'url'" class="flex-1 space-y-1">
                <label class="block text-[11px] text-gray-400">{{ currentLocale === 'km' ? 'បិទភ្ជាប់តំណរូបភាព (URL):' : 'Paste direct image URL:' }}</label>
                <input v-model="formData.image" type="url" placeholder="https://example.com/product.jpg"
                  class="w-full rounded-xl bg-gray-800 px-3 py-1.5 text-xs text-white placeholder-gray-500 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
              </div>

              <!-- Mode 3: Mart Presets -->
              <div v-else class="flex-1 overflow-x-auto pb-1">
                <p class="text-[11px] text-gray-400 mb-1.5">{{ currentLocale === 'km' ? 'ជ្រើសរើសរូបភាពគំរូទូទៅ:' : 'Pick standard mart preset:' }}</p>
                <div class="flex gap-2">
                  <button v-for="preset in PRESET_IMAGES" :key="preset.label" type="button"
                    @click="formData.image = preset.url"
                    class="h-10 w-10 rounded-lg overflow-hidden border border-white/10 hover:border-emerald-500 shrink-0 transition"
                    :title="preset.label">
                    <img :src="preset.url" :alt="preset.label" class="w-full h-full object-cover" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Buttons -->
          <div class="border-t border-white/10 pt-4 flex items-center justify-end gap-3">
            <button type="button" @click="showAddModal = false; showEditModal = false"
              class="px-4 py-2 rounded-xl text-xs font-medium text-gray-400 hover:text-white transition">
              {{ t('common.cancel') }}
            </button>
            <button type="submit"
              class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-xs shadow-lg shadow-emerald-600/25 transition">
              {{ showAddModal ? t('common.save') : t('common.edit') }}
            </button>
          </div>

        </form>
      </div>
    </div>

  </div>
</template>
