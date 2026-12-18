<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { posState, posService, printThermalReceipt } from '@/utils/posStorage'
import ThemeToggle from '@/components/ThemeToggle.vue'
import LanguageToggle from '@/components/LanguageToggle.vue'
import { t, currentLocale, viewingCurrency, formatCurrency } from '@/utils/i18n'

const searchQuery = ref('')
const selectedCategory = ref('All')
const discountPercent = ref(0)
const heldOrders = ref([])

const showPaymentModal = ref(false)
const showReceiptModal = ref(false)
const selectedPaymentMethod = ref('Cash') 
const amountTendered = ref('')
const currentOrderReceipt = ref(null)

const categories = computed(() => posService.getCategories())

const filteredProducts = computed(() => {
  return posState.products.filter(product => {
    const matchesCat = selectedCategory.value === 'All' || product.category === selectedCategory.value
    const query = searchQuery.value.trim().toLowerCase()
    const matchesSearch = !query ||
      product.name.toLowerCase().includes(query) ||
      (product.barcode && product.barcode.includes(query))
    return matchesCat && matchesSearch
  })
})

const subtotal = computed(() => {
  return posState.cart.reduce((sum, item) => sum + (item.price * item.quantity), 0)
})

const discountAmount = computed(() => {
  if (discountPercent.value <= 0) return 0
  return (subtotal.value * discountPercent.value) / 100
})

const taxAmount = computed(() => {
  const taxable = subtotal.value - discountAmount.value
  return (taxable * (posState.settings.taxRate || 0)) / 100
})

const grandTotal = computed(() => {
  const total = subtotal.value - discountAmount.value + taxAmount.value
  return Math.max(0, total)
})

// Currency & Exchange Rate State (USD vs Khmer Riel)
const exchangeRate = computed(() => parseFloat(posState.settings.khrExchangeRate) || 4100)
const checkoutCurrency = ref(posState.settings.defaultPaymentCurrency || 'USD')

const totalInUSD = computed(() => {
  if (posState.settings.currency === '៛') {
    return parseFloat((grandTotal.value / exchangeRate.value).toFixed(2))
  }
  return parseFloat(grandTotal.value.toFixed(2))
})

const totalInKHR = computed(() => {
  if (posState.settings.currency === '៛') {
    return Math.round(grandTotal.value)
  }
  return Math.round(grandTotal.value * exchangeRate.value)
})

const activePaymentTotal = computed(() => {
  return checkoutCurrency.value === 'KHR' ? totalInKHR.value : totalInUSD.value
})

const activeCurrencySymbol = computed(() => {
  return checkoutCurrency.value === 'KHR' ? '៛' : '$'
})

const totalCartItems = computed(() => {
  return posState.cart.reduce((sum, item) => sum + item.quantity, 0)
})

const changeDue = computed(() => {
  const tendered = parseFloat(amountTendered.value) || 0
  return Math.max(0, tendered - activePaymentTotal.value)
})

const isCashValid = computed(() => {
  if (selectedPaymentMethod.value !== 'Cash') return true
  const tendered = parseFloat(amountTendered.value) || 0
  return tendered >= activePaymentTotal.value
})

// Barcode Scanning State
const barcodeInput = ref('')
const scannerInputRef = ref(null)
const scanNotification = ref(null)
const lastScannedId = ref(null)
const barcodeToPcConnected = ref(false)
let notificationTimer = null
let scannerEventSource = null
let hardwareBuffer = ''
let scannerTimer = null
let lastProcessedScanTime = 0
let lastProcessedBarcode = ''

// Web Audio API Synthesizer for POS Supermarket Scanner Sound
function playScannerAudio(isSuccess = true) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return
    const ctx = new AudioContextClass()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)

    if (isSuccess) {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(1750, ctx.currentTime)
      gain.gain.setValueAtTime(0.2, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.08)
    } else {
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(240, ctx.currentTime)
      gain.gain.setValueAtTime(0.25, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.22)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.22)
    }
  } catch (e) { 
  }
}

function showScannerToast(type, message, product = null) {
  if (notificationTimer) clearTimeout(notificationTimer)
  scanNotification.value = { type, message, product }
  notificationTimer = setTimeout(() => {
    scanNotification.value = null
  }, 3200)
}

// Workflow: Look up product -> check stock -> directly add to cart -> sound + visual toast!
function processBarcodeScan(rawCode, sourceLabel = 'Scanner') {
  const code = (rawCode || '').replace(/[\r\n\t]/g, '').trim()
  if (!code || code.length < 2) return false

  // Prevent duplicate additions if scan arrives from both SSE stream and keyboard wedge emulation within 700ms
  const now = Date.now()
  if (code === lastProcessedBarcode && (now - lastProcessedScanTime < 700)) {
    return true
  }
  lastProcessedScanTime = now
  lastProcessedBarcode = code

  // Resilient product matching (exact, ID, _id, customId, or stripped leading zeros)
  const match = posState.products.find(p => {
    if (!p) return false
    const pBarcode = String(p.barcode || '').trim()
    const pId = String(p.id || '').trim()
    const pDbId = String(p._id || '').trim()
    const pCustomId = String(p.customId || '').trim()

    if (pBarcode === code || pId === code || pDbId === code || pCustomId === code) return true

    // Compare without leading zeros (e.g. UPC-A 028400043816 vs 28400043816)
    const stripZerosInput = code.replace(/^0+/, '')
    const stripZerosProduct = pBarcode.replace(/^0+/, '')
    if (stripZerosInput && stripZerosProduct && stripZerosInput === stripZerosProduct) return true

    return false
  })

  if (!match) {
    playScannerAudio(false)
    showScannerToast('error', `Barcode "${code}" not found in catalog`)
    return false
  }

  // Stock availability check
  if (match.stock <= 0) {
    playScannerAudio(false)
    showScannerToast('error', `Out of Stock: "${match.name}" (0 units remaining)`, match)
    return false
  }

  const existingInCart = posState.cart.find(item => item.id === match.id)
  if (existingInCart && existingInCart.quantity >= match.stock) {
    playScannerAudio(false)
    showScannerToast('error', `Max Stock Reached: Only ${match.stock} available for "${match.name}"`, match)
    return false
  }

  // Direct to cart action
  posService.addToCart(match)
  playScannerAudio(true)

  // Highlight cart row
  lastScannedId.value = match.id
  setTimeout(() => {
    if (lastScannedId.value === match.id) lastScannedId.value = null
  }, 1600)

  const inCartItem = posState.cart.find(item => item.id === match.id)
  const currentQty = inCartItem ? inCartItem.quantity : 1

  showScannerToast(
    'success',
    `Scanned (${sourceLabel}): "${match.name}" added to cart (Total: ${currentQty})`,
    match
  )

  return true
}

function handleScannerSubmit() {
  const code = (barcodeInput.value || hardwareBuffer).trim()
  barcodeInput.value = ''
  hardwareBuffer = ''
  if (scannerTimer) clearTimeout(scannerTimer)
  if (code) {
    processBarcodeScan(code, 'Manual / Scanner')
  }
  if (scannerInputRef.value) {
    scannerInputRef.value.focus()
  }
}

function handleSearchEnter() {
  if (!searchQuery.value.trim()) return
  const query = searchQuery.value.trim()
  const exactMatch = posState.products.find(p => p.barcode === query || String(p.id) === query)
  if (exactMatch) {
    processBarcodeScan(exactMatch.barcode || exactMatch.id, 'Search Bar')
    searchQuery.value = ''
  } else if (filteredProducts.value.length === 1) {
    processBarcodeScan(filteredProducts.value[0].barcode || filteredProducts.value[0].id, 'Search Bar')
    searchQuery.value = ''
  }
}

// Global Hardware Barcode Scanner & Barcode to PC Wedge Listener
function onGlobalKeyDown(e) {
  // If payment, receipt, or any dialog modal (e.g. Switch Role) is open, do not intercept
  if (showPaymentModal.value || showReceiptModal.value || document.querySelector('[role="dialog"]')) return

  const activeTag = document.activeElement ? document.activeElement.tagName : ''
  const isDedicatedScanner = document.activeElement?.dataset?.scanner === 'true'

  // If user is typing in general text inputs (other than the scanner box), allow normal typing
  if ((activeTag === 'INPUT' || activeTag === 'TEXTAREA') && !isDedicatedScanner) {
    return
  }

  // Enter or Tab triggers immediate scan submission
  if (e.key === 'Enter' || e.key === 'Tab') {
    const candidate = (isDedicatedScanner && barcodeInput.value ? barcodeInput.value : hardwareBuffer).trim()
    if (candidate.length >= 2) {
      e.preventDefault()
      processBarcodeScan(candidate, isDedicatedScanner ? 'Scanner Input' : 'Barcode Gun')
      hardwareBuffer = ''
      barcodeInput.value = ''
      if (scannerTimer) clearTimeout(scannerTimer)
      if (scannerInputRef.value) scannerInputRef.value.focus()
      return
    }
  }

  // Accumulate printable characters
  if (e.key.length === 1) {
    hardwareBuffer += e.key

    if (scannerTimer) clearTimeout(scannerTimer)

    // Inactivity timeout: if barcode scanner emits without Enter, auto-submit after 350ms pause
    scannerTimer = setTimeout(() => {
      const candidate = (isDedicatedScanner && barcodeInput.value ? barcodeInput.value : hardwareBuffer).trim()
      if (candidate.length >= 3) {
        processBarcodeScan(candidate, 'Auto Scanner')
        hardwareBuffer = ''
        if (isDedicatedScanner) barcodeInput.value = ''
      }
    }, 350)
  }
}

// Global Paste Listener (supports Barcode to PC clipboard mode or copy-paste)
function onGlobalPaste(e) {
  if (showPaymentModal.value || showReceiptModal.value || document.querySelector('[role="dialog"]')) return
  const pasted = (e.clipboardData || window.clipboardData)?.getData('text')
  if (pasted && pasted.trim().length >= 2) {
    const clean = pasted.trim()
    if (processBarcodeScan(clean, 'Pasted')) {
      e.preventDefault()
      hardwareBuffer = ''
      barcodeInput.value = ''
    }
  }
}

// Real-time integration with Barcode to PC Server via SSE stream
function connectScannerStream() {
  try {
    const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000/api'
    const streamUrl = `${API_BASE}/scanner/stream`
    scannerEventSource = new EventSource(streamUrl)

    scannerEventSource.onopen = () => {
      barcodeToPcConnected.value = true
    }

    scannerEventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data)
        if (payload.type === 'scan' && payload.barcode) {
          processBarcodeScan(payload.barcode, 'Barcode to PC')
        }
      } catch (err) {
        // ignore parse errors
      }
    }

    scannerEventSource.onerror = () => {
      barcodeToPcConnected.value = false
    }
  } catch (err) {
    console.warn('Scanner stream init note:', err.message)
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeyDown)
  window.addEventListener('paste', onGlobalPaste)
  connectScannerStream()
  if (scannerInputRef.value) {
    scannerInputRef.value.focus()
  }
})

onUnmounted(() => {
  stopKhqrTimers()
  window.removeEventListener('keydown', onGlobalKeyDown)
  window.removeEventListener('paste', onGlobalPaste)
  if (scannerTimer) clearTimeout(scannerTimer)
  if (scannerEventSource) {
    scannerEventSource.close()
    scannerEventSource = null
  }
})

// Cart actions
function addToCart(product) {
  if (product.stock <= 0) return
  const inCart = posState.cart.find(item => item.id === product.id)
  if (inCart && inCart.quantity >= product.stock) {
    alert(`Only ${product.stock} units available in stock.`)
    return
  }
  posService.addToCart(product)
}

function incrementQty(item) {
  const product = posState.products.find(p => p.id === item.id)
  if (product && item.quantity >= product.stock) {
    alert(`Maximum available stock reached (${product.stock} units).`)
    return
  }
  posService.updateCartQuantity(item.id, item.quantity + 1)
}

function decrementQty(item) {
  posService.updateCartQuantity(item.id, item.quantity - 1)
}

function removeItem(item) {
  posService.removeFromCart(item.id)
}

function clearCart() {
  if (posState.cart.length === 0) return
  if (confirm('Clear current cart?')) {
    posService.clearCart()
    discountPercent.value = 0
  }
}

function holdOrder() {
  if (posState.cart.length === 0) return
  heldOrders.value.push({
    id: 'HOLD-' + (heldOrders.value.length + 1),
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    items: JSON.parse(JSON.stringify(posState.cart)),
    discount: discountPercent.value
  })
  posService.clearCart()
  discountPercent.value = 0
}

function recallOrder(index) {
  if (posState.cart.length > 0 && !confirm('Replace current cart with held order?')) {
    return
  }
  const order = heldOrders.value.splice(index, 1)[0]
  posState.cart = order.items
  discountPercent.value = order.discount || 0
}

// KHQR Dynamic Payment State (API KHQR Pro & Bakong)
const khqrData = ref(null)
const khqrLoading = ref(false)
const khqrError = ref('')
const khqrPaid = ref(false)
const khqrSecondsRemaining = ref(300)
let khqrPollTimer = null
let khqrCountdownTimer = null

function formatKhqrCountdown(sec) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function stopKhqrTimers() {
  if (khqrPollTimer) {
    clearInterval(khqrPollTimer)
    khqrPollTimer = null
  }
  if (khqrCountdownTimer) {
    clearInterval(khqrCountdownTimer)
    khqrCountdownTimer = null
  }
}

async function fetchDynamicKhqr() {
  stopKhqrTimers()
  khqrLoading.value = true
  khqrError.value = ''
  khqrPaid.value = false
  khqrSecondsRemaining.value = 300

  const orderId = `ORD-${Date.now().toString().slice(-6)}`
  const currency = checkoutCurrency.value
  const amount = activePaymentTotal.value

  try {
    const data = await posService.generateKHQR({
      amount,
      currency,
      orderId,
      memo: `SystemPOS ${orderId}`
    })

    if (data && (data.qr_image || data.qr)) {
      khqrData.value = data
      startKhqrPolling(data.md5, data.orderId)
    } else {
      khqrError.value = 'Failed to generate dynamic KHQR payment.'
    }
  } catch (err) {
    khqrError.value = 'Could not connect to KHQR gateway.'
  } finally {
    khqrLoading.value = false
  }
}

function startKhqrPolling(md5, orderId) {
  stopKhqrTimers()

  khqrCountdownTimer = setInterval(() => {
    if (khqrSecondsRemaining.value > 0) {
      khqrSecondsRemaining.value--
    } else {
      stopKhqrTimers()
    }
  }, 1000)

  if (!md5) return
  khqrPollTimer = setInterval(async () => {
    try {
      const res = await posService.checkKHQRPayment(md5, orderId)
      if (res && res.paid) {
        stopKhqrTimers()
        khqrPaid.value = true
        setTimeout(() => {
          completeCheckout()
        }, 1200)
      }
    } catch (e) {
      // Ignore polling errors
    }
  }, 2500)
}

function setPaymentMethod(method) {
  selectedPaymentMethod.value = method
  if (method === 'QR Code') {
    fetchDynamicKhqr()
  } else {
    stopKhqrTimers()
  }
}

function setCheckoutCurrency(curr) {
  checkoutCurrency.value = curr
  if (curr === 'KHR') {
    amountTendered.value = String(totalInKHR.value)
  } else {
    amountTendered.value = totalInUSD.value.toFixed(2)
  }
  if (selectedPaymentMethod.value === 'QR Code') {
    fetchDynamicKhqr()
  }
}

function closePaymentModal() {
  stopKhqrTimers()
  showPaymentModal.value = false
}

async function simulateTestKhqrPayment() {
  if (khqrData.value?.md5) {
    await posService.simulateKHQRPayment(khqrData.value.md5)
    stopKhqrTimers()
    khqrPaid.value = true
    setTimeout(() => {
      completeCheckout()
    }, 1000)
  }
}

const dualCurrencyConversion = computed(() => {
  const rate = exchangeRate.value
  if (checkoutCurrency.value === 'KHR') {
    return `≈ $${totalInUSD.value.toFixed(2)} USD (@ ${rate.toLocaleString()} ៛/$)`
  } else {
    return `≈ ${totalInKHR.value.toLocaleString()} ៛ KHR (@ ${rate.toLocaleString()} ៛/$)`
  }
})

function formatReceiptPrice(val) {
  const num = parseFloat(val) || 0
  if (currentOrderReceipt.value?.currencyCode === 'KHR' || currentOrderReceipt.value?.currency === '៛') {
    return `${Math.round(num).toLocaleString()} ៛`
  }
  return `$${num.toFixed(2)}`
}

// Payment & Checkout
function openPaymentModal() {
  if (posState.cart.length === 0) return
  selectedPaymentMethod.value = 'Cash'
  checkoutCurrency.value = posState.settings.defaultPaymentCurrency || (currentLocale.value === 'km' ? 'KHR' : 'USD')
  if (checkoutCurrency.value === 'KHR') {
    amountTendered.value = String(totalInKHR.value)
  } else {
    amountTendered.value = totalInUSD.value.toFixed(2)
  }
  showPaymentModal.value = true
}

function setQuickCash(amount) {
  if (amount === 'exact') {
    amountTendered.value = String(activePaymentTotal.value)
  } else {
    amountTendered.value = String(amount)
  }
}

async function completeCheckout() {
  if (!isCashValid.value) return
  stopKhqrTimers()

  const rate = exchangeRate.value || 4100
  const isKhr = checkoutCurrency.value === 'KHR'

  const currentTotal = activePaymentTotal.value
  const currentSubtotal = isKhr ? totalInKHR.value : subtotal.value
  const currentDiscount = isKhr ? Math.round(discountAmount.value * rate) : discountAmount.value
  const currentTax = isKhr ? Math.round(taxAmount.value * rate) : taxAmount.value

  const tendered = selectedPaymentMethod.value === 'Cash'
    ? (parseFloat(amountTendered.value) || currentTotal)
    : currentTotal

  const change = selectedPaymentMethod.value === 'Cash'
    ? changeDue.value
    : 0

  const orderItems = posState.cart.map(item => ({
    ...item,
    price: isKhr ? Math.round(item.price * rate) : item.price,
    subtotal: isKhr ? Math.round(item.subtotal * rate) : item.subtotal,
    priceUSD: item.price,
    priceKHR: Math.round(item.price * rate),
    subtotalUSD: item.subtotal,
    subtotalKHR: Math.round(item.subtotal * rate)
  }))

  const orderData = {
    items: orderItems,
    subtotal: currentSubtotal,
    discount: currentDiscount,
    tax: currentTax,
    total: currentTotal,
    totalUSD: totalInUSD.value,
    totalKHR: totalInKHR.value,
    subtotalUSD: subtotal.value,
    subtotalKHR: Math.round(subtotal.value * rate),
    taxUSD: taxAmount.value,
    taxKHR: Math.round(taxAmount.value * rate),
    discountUSD: discountAmount.value,
    discountKHR: Math.round(discountAmount.value * rate),
    paymentMethod: selectedPaymentMethod.value === 'QR Code' ? 'KHQR' : selectedPaymentMethod.value,
    amountTendered: tendered,
    change: change,
    currency: activeCurrencySymbol.value,
    currencyCode: checkoutCurrency.value,
    exchangeRate: rate
  }

  const completed = await posService.createOrder(orderData)
  currentOrderReceipt.value = {
    ...completed,
    currency: activeCurrencySymbol.value,
    currencyCode: checkoutCurrency.value,
    items: orderItems
  }

  showPaymentModal.value = false
  discountPercent.value = 0
  showReceiptModal.value = true
}

function printReceipt() {
  if (currentOrderReceipt.value) {
    printThermalReceipt(currentOrderReceipt.value, posState.settings)
  } else {
    window.print()
  }
}

function closeReceipt() {
  showReceiptModal.value = false
  currentOrderReceipt.value = null
}

function formatPrice(val) {
  return formatCurrency(val)
}
</script>

<template>
  <div class="min-h-[calc(100vh-4rem)] lg:h-screen flex flex-col lg:flex-row lg:overflow-hidden bg-gray-800 text-white pb-16 lg:pb-0">
    <div class="flex-1 flex flex-col min-w-0 lg:border-r border-white/10 bg-gray-800 lg:overflow-hidden">

      <div class="px-3 sm:px-4 py-2.5 bg-gray-900 border-b border-white/10 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
        <div class="flex items-center justify-between sm:justify-start gap-2.5">
          <!-- Live Scanner Indicator -->
          <div :class="[
            'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition',
            barcodeToPcConnected 
              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 shadow-sm shadow-emerald-500/20' 
              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
          ]">
            <span class="relative flex h-2 w-2">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span class="font-bold">{{ barcodeToPcConnected ? t('register.barcodeConnected') : t('register.barcodeDisconnected') }}</span>
          </div>
          <span class="text-xs text-gray-400 hidden xl:inline">
            {{ barcodeToPcConnected ? 'Mobile scanner connected! Aim phone camera at any barcode' : t('register.barcodePlaceholder') }}
          </span>
        </div>

        <!-- Scanner Gun Input, Language Toggle & Theme Toggle -->
        <div class="flex items-center gap-2 w-full sm:w-auto sm:flex-1 sm:max-w-lg justify-end">
          <form @submit.prevent="handleScannerSubmit" class="flex items-center gap-2 flex-1 min-w-0 sm:max-w-sm">
            <div class="relative flex-1">
              <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-emerald-400">
                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 3.75 9.375v-4.5ZM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM14.625 3.75h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM14.625 14.625h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5c0-.621.504-1.125 1.125-1.125Z" />
                </svg>
              </div>
              <input ref="scannerInputRef" v-model="barcodeInput" data-scanner="true" type="search"
                name="pos-barcode-scanner" autocomplete="off" data-lpignore="true" data-form-type="other"
                :placeholder="t('register.barcodePlaceholder')"
                class="w-full rounded-lg bg-gray-800 pl-9 pr-3 py-1.5 text-xs text-white placeholder-gray-400 ring-1 ring-emerald-500/40 focus:ring-2 focus:ring-emerald-500 outline-none transition font-mono" />
            </div>
            <button type="submit"
              class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md shadow-emerald-600/20 transition shrink-0">
              Scan
            </button>
          </form>
          <LanguageToggle variant="compact" />
          <ThemeToggle variant="icon" />
        </div>
      </div>

      <!-- Quick Test Barcode Bar (for rapid click-to-scan demo) -->
      <div v-if="posState.products.length > 0"
        class="px-4 py-1.5 bg-gray-900/60 border-b border-white/5 flex items-center gap-2 overflow-x-auto text-[11px] scrollbar-thin">
        <span class="text-gray-400 font-medium shrink-0 flex items-center gap-1">
          <svg class="h-3.5 w-3.5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z" />
          </svg>
          Quick Barcode Demo:
        </span>
        <button v-for="p in posState.products.slice(0, 5)" :key="'scan-' + p.id"
          @click="processBarcodeScan(p.barcode)"
          :title="`Scan barcode ${p.barcode} for ${p.name}`"
          class="px-2 py-0.5 rounded bg-gray-800 hover:bg-emerald-600/30 hover:border-emerald-500/40 border border-white/10 text-gray-300 hover:text-white transition whitespace-nowrap shrink-0 flex items-center gap-1.5">
          <span class="font-mono text-emerald-400">{{ p.barcode }}</span>
          <span class="truncate max-w-[100px]">({{ p.name }})</span>
        </button>
      </div>

      <!-- Instant Scanner Feedback Toast -->
      <transition enter-active-class="transition duration-200 ease-out" enter-from-class="transform -translate-y-2 opacity-0"
        enter-to-class="transform translate-y-0 opacity-100" leave-active-class="transition duration-150 ease-in"
        leave-from-class="transform translate-y-0 opacity-100" leave-to-class="transform -translate-y-2 opacity-0">
        <div v-if="scanNotification" :class="[
          'px-4 py-2 border-b text-xs flex items-center justify-between gap-2 shadow-inner',
          scanNotification.type === 'success' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-red-500/15 border-red-500/30 text-red-300'
        ]">
          <div class="flex items-center gap-2">
            <svg v-if="scanNotification.type === 'success'" class="h-4 w-4 text-emerald-400 shrink-0" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clip-rule="evenodd" />
            </svg>
            <svg v-else class="h-4 w-4 text-red-400 shrink-0" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clip-rule="evenodd" />
            </svg>
            <span class="font-medium">{{ scanNotification.message }}</span>
          </div>
          <span class="text-[10px] text-gray-400 font-mono">⚡ Direct to Cart</span>
        </div>
      </transition>

      <div class="p-3 sm:p-4 border-b border-white/10 space-y-3 bg-gray-800 shrink-0">
        <div class="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <div class="relative flex-1">
            <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
              <svg class="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
            </div>
            <input v-model="searchQuery" @keydown.enter="handleSearchEnter" type="search"
              name="pos-product-search" autocomplete="off" data-lpignore="true" data-form-type="other"
              placeholder="Search product name or scan barcode (Press Enter)..."
              class="w-full rounded-lg bg-gray-800 pl-9 pr-4 py-2 text-sm text-white placeholder-gray-400 ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none transition" />
            <button v-if="searchQuery" @click="searchQuery = ''"
              class="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-gray-400 hover:text-white">
              Clear
            </button>
          </div>
          <div v-if="heldOrders.length > 0" class="flex items-center gap-1.5 shrink-0">
            <span class="text-xs text-amber-400 font-medium">Held ({{ heldOrders.length }}):</span>
            <button v-for="(hold, idx) in heldOrders" :key="hold.id" @click="recallOrder(idx)"
              class="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-semibold hover:bg-amber-500/30 transition ring-1 ring-amber-500/30">
              #{{ hold.id }}
            </button>
          </div>
        </div>
        <div class="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
          <button v-for="cat in categories" :key="cat" @click="selectedCategory = cat" :class="[
            'px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition shrink-0',
            selectedCategory === cat
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
              : 'bg-gray-800/80 text-gray-300 hover:bg-gray-800 hover:text-white ring-1 ring-white/10'
          ]">
            {{ cat }}
          </button>
        </div>
      </div>
      <div class="flex-1 lg:overflow-y-auto p-3 sm:p-4 transform-gpu">
        <div v-if="filteredProducts.length === 0" class="flex flex-col items-center justify-center h-64 text-gray-500">
          <svg class="h-10 w-10 mb-2 stroke-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
          </svg>
          <p class="text-sm">No products found matching "{{ searchQuery }}"</p>
          <p class="text-xs mt-1 text-gray-600">You can add new custom products in Products & Stock.</p>
        </div>

        <div v-else class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-3.5">
          <div v-for="product in filteredProducts" :key="product.id" @click="addToCart(product)" :class="[
            'group relative rounded-xl bg-gray-800 border overflow-hidden flex flex-col cursor-pointer transition select-none',
            lastScannedId === product.id ? 'border-emerald-500 ring-2 ring-emerald-500/50 shadow-lg shadow-emerald-500/20' : 'border-white/10',
            product.stock <= 0
              ? 'opacity-40 cursor-not-allowed border-red-500/20'
              : 'hover:border-emerald-500/60 hover:shadow-lg hover:shadow-emerald-500/10 active:scale-[0.98]'
          ]">
            <div class="aspect-4/3 w-full bg-gray-800 overflow-hidden relative">
              <img :src="product.image" :alt="product.name"
                class="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                loading="lazy"
                @error="$event.target.src = 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300&auto=format&fit=crop&q=80'" />
              <span
                class="absolute top-2 left-2 bg-gray-950/80 backdrop-blur text-[10px] font-semibold text-gray-300 px-2 py-0.5 rounded-md border border-white/10">
                {{ product.category }}
              </span>
              
              <span :class="[
                'absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded-md backdrop-blur',
                product.stock <= 0
                  ? 'bg-red-500/90 text-white'
                  : product.stock <= 10
                    ? 'bg-amber-500/90 text-white'
                    : 'bg-emerald-600/80 text-white'
              ]">
                {{ product.stock <= 0 ? t('products.outOfStock') : `${product.stock} ${t('common.units')}` }}
              </span>
            </div>

            <div class="p-3 flex-1 flex flex-col justify-between">
              <div>
                <h3 class="text-xs sm:text-sm font-medium text-white line-clamp-2 leading-tight">
                  {{ product.name }}
                </h3>
                <div v-if="product.barcode" class="mt-1 flex items-center gap-1.5">
                  <span class="text-[10px] text-gray-400 font-mono">#{{ product.barcode }}</span>
                  <button type="button" @click.stop="processBarcodeScan(product.barcode)"
                    title="Simulate Barcode Scan into Cart"
                    class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/30 transition">
                    Scan
                  </button>
                </div>
              </div>
              <div class="mt-2.5 flex items-center justify-between">
                <div class="flex flex-col">
                  <span class="text-sm sm:text-base font-bold text-emerald-400/90">
                    {{ formatPrice(product.price) }}
                  </span>
                  <span class="text-[10px] text-gray-400">
                    {{ currentLocale === 'km' ? `$${(parseFloat(product.price) || 0).toFixed(2)}` : `${Math.round((parseFloat(product.price) || 0) * exchangeRate).toLocaleString()} ៛` }}
                  </span>
                </div>
                <span
                  class="h-6 w-6 rounded-lg bg-emerald-500/15 text-emerald-400 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center transition">
                  <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- RIGHT: ORDER CART & BILL PANEL -->
    <div id="pos-cart-panel" class="w-full lg:w-96 xl:w-[25rem] flex flex-col bg-gray-800 border-t lg:border-t-0 lg:border-l border-white/10 shrink-0 lg:h-screen">

      <!-- Cart Header -->
      <div class="p-4 border-b border-white/10 flex items-center justify-between bg-gray-800">
        <div class="flex items-center gap-2">
          <div class="h-8 w-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
            </svg>
          </div>
          <div>
            <h2 class="text-sm font-semibold text-white">{{ t('register.title') }}</h2>
            <p class="text-[11px] text-gray-400">{{ totalCartItems }} {{ t('common.units') }}</p>
          </div>
        </div>

        <div class="flex items-center gap-1">
          <button @click="holdOrder" :disabled="posState.cart.length === 0" :title="t('register.hold')"
            class="p-1.5 text-xs text-amber-500 hover:text-amber-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/5 rounded-lg transition font-medium">
            {{ t('register.hold') }}
          </button>
          <button @click="clearCart" :disabled="posState.cart.length === 0" :title="t('register.clearCart')"
            class="p-1.5 text-xs text-red-500 hover:text-red-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/5 rounded-lg transition font-medium">
            {{ t('register.clearCart') }}
          </button>
        </div>
      </div>

      <!-- Cart Items List (Scrollable) -->
      <div class="flex-1 overflow-y-auto p-4 space-y-2.5">
        <div v-if="posState.cart.length === 0" class="flex flex-col items-center justify-center h-48 text-gray-500 text-center">
          <svg class="h-10 w-10 mb-2 stroke-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
          </svg>
          <p class="text-xs font-medium">{{ t('register.cartEmpty') }}</p>
          <p class="text-[11px] text-gray-400 mt-0.5">{{ t('register.cartEmptyDesc') }}</p>
        </div>

        <div v-for="item in posState.cart" :key="item.id"
          class="flex items-center gap-3 p-2.5 rounded-xl border transition-all duration-300"
          :class="lastScannedId === item.id ? 'bg-emerald-500/20 border-emerald-500/60 shadow-md shadow-emerald-500/10 ring-1 ring-emerald-500/40' : 'bg-gray-800/60 border-white/5 hover:border-white/10'">
          <img :src="item.image" :alt="item.name" class="h-12 w-12 rounded-lg object-cover bg-gray-800 shrink-0" />
          <div class="flex-1 min-w-0">
            <h4 class="text-xs font-medium text-white truncate">{{ item.name }}</h4>
            <p class="text-[11px] text-emerald-400 font-semibold">{{ formatPrice(item.price) }}</p>
          </div>

          <!-- Quantity Stepper -->
          <div class="flex items-center gap-1.5 bg-gray-800 px-1.5 py-1 rounded-lg border border-white/10">
            <button @click="decrementQty(item)"
              class="h-5 w-5 rounded text-gray-300 hover:text-white hover:bg-white/10 flex items-center justify-center text-xs transition">
              -
            </button>
            <span class="text-xs font-bold text-white min-w-4 text-center">{{ item.quantity }}</span>
            <button @click="incrementQty(item)"
              class="h-5 w-5 rounded text-gray-300 hover:text-white hover:bg-white/10 flex items-center justify-center text-xs transition">
              +
            </button>
          </div>

          <!-- Line item total & Delete -->
          <div class="text-right min-w-[50px]">
            <p class="text-xs font-bold text-white">{{ formatPrice(item.subtotal) }}</p>
            <button @click="removeItem(item)" class="text-[10px] text-red-500 hover:text-red-300 mt-0.5">
              {{ t('common.delete') }}
            </button>
          </div>
        </div>
      </div>

      <!-- Bill Calculations & Checkout Footer -->
      <div class="p-4 border-t border-white/10 bg-gray-800/50 space-y-3">
        <!-- Discount Selector -->
        <div class="flex items-center justify-between text-xs text-gray-400">
          <span>{{ t('register.discount') }}</span>
          <div class="flex items-center gap-1">
            <button v-for="d in [0, 5, 10, 15]" :key="d" @click="discountPercent = d" :class="[
              'px-2 py-0.5 rounded text-[11px] font-medium transition',
              discountPercent === d ? 'bg-emerald-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
            ]">
              {{ d }}%
            </button>
          </div>
        </div>

        <!-- Breakdown -->
        <div class="space-y-1.5 text-xs text-gray-400 border-t border-white/5 pt-2">
          <div class="flex justify-between">
            <span>{{ t('register.subtotal') }}</span>
            <span class="text-gray-200">{{ formatPrice(subtotal) }}</span>
          </div>
          <div v-if="discountPercent > 0" class="flex justify-between text-emerald-400">
            <span>{{ t('register.discount') }} ({{ discountPercent }}%)</span>
            <span>-{{ formatPrice(discountAmount) }}</span>
          </div>
          <div class="flex justify-between">
            <span>{{ t('register.tax') }} ({{ posState.settings.taxRate }}%)</span>
            <span class="text-gray-200">{{ formatPrice(taxAmount) }}</span>
          </div>
        </div>

        <!-- Grand Total with Currency Switcher -->
        <div class="border-t border-white/10 pt-2 flex items-center justify-between">
          <div>
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-medium text-gray-400">{{ t('register.totalPayable') }}</span>
              <button @click="setCheckoutCurrency(checkoutCurrency === 'USD' ? 'KHR' : 'USD')"
                class="px-1.5 py-0.5 rounded text-[10px] font-bold transition flex items-center gap-1 border"
                :class="checkoutCurrency === 'KHR'
                  ? 'bg-red-500/15 border-red-500/30 text-red-400 hover:bg-red-500/25'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25'"
                title="Click to toggle currency between USD and Khmer Riel">
                <span>{{ checkoutCurrency === 'KHR' ? '៛ KHR' : '$ USD' }}</span>
                <span class="text-[9px] opacity-75">⇄</span>
              </button>
            </div>
            <p class="text-xl font-black text-white tracking-tight">
              {{ checkoutCurrency === 'KHR' ? `${totalInKHR.toLocaleString()} ៛` : `$${totalInUSD.toFixed(2)}` }}
            </p>
            <p class="text-[10px] text-gray-400">
              {{ dualCurrencyConversion }}
            </p>
          </div>
          <button @click="openPaymentModal" :disabled="posState.cart.length === 0"
            class="flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-sm shadow-lg shadow-emerald-600/25 disabled:opacity-40 disabled:cursor-not-allowed transition">
            <span>{{ t('register.charge') }}</span>
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
            </svg>
          </button>
        </div>
      </div>
    </div>

    <!-- MOBILE FLOATING CART BAR (< lg) -->
    <div v-if="posState.cart.length > 0"
      class="lg:hidden fixed bottom-3 inset-x-3 z-30">
      <a href="#pos-cart-panel"
        class="flex items-center justify-between px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-xl border border-emerald-400/30">
        <div class="flex items-center gap-2.5">
          <span class="px-2 py-0.5 rounded-lg bg-white/20 text-xs font-bold">{{ totalCartItems }}</span>
          <span class="text-xs font-semibold">{{ t('register.title') }}</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-sm font-black">
            {{ checkoutCurrency === 'KHR' ? `${totalInKHR.toLocaleString()} ៛` : `$${totalInUSD.toFixed(2)}` }}
          </span>
          <span class="text-xs font-semibold opacity-90">↓</span>
        </div>
      </a>
    </div>

    <!-- PAYMENT MODAL -->
    <div v-if="showPaymentModal" class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div class="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <!-- Modal Header -->
        <div class="px-5 py-3 border-b border-white/10 flex items-center justify-between bg-gray-900 shrink-0">
          <div>
            <h3 class="text-base font-bold text-white">{{ t('register.paymentCheckout') }}</h3>
            <p class="text-xs text-gray-400">
              {{ totalCartItems }} {{ t('common.units') }} • {{ t('receipt.total') }}:
              <span class="font-black text-sm" :class="checkoutCurrency === 'KHR' ? 'text-red-400' : 'text-emerald-400'">
                {{ checkoutCurrency === 'KHR' ? `${totalInKHR.toLocaleString()} ៛` : `$${totalInUSD.toFixed(2)}` }}
              </span>
              <span class="text-[10px] text-gray-400 ml-1">({{ dualCurrencyConversion }})</span>
            </p>
          </div>
          <button @click="closePaymentModal" class="text-gray-400 hover:text-white transition">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Scrollable Modal Body -->
        <div class="flex-1 overflow-y-auto">
        <!-- Currency Selector (USD vs Khmer Riel) -->
        <div class="px-5 pt-3 pb-0">
          <div class="p-2 rounded-xl bg-gray-800/80 border border-white/10 flex items-center justify-between">
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-medium text-gray-400">{{ t('common.currency') }}:</span>
              <span class="text-xs font-bold" :class="checkoutCurrency === 'KHR' ? 'text-red-400' : 'text-emerald-400'">
                {{ checkoutCurrency === 'KHR' ? t('common.khr') : t('common.usd') }}
              </span>
              <span class="text-[10px] text-gray-400 hidden sm:inline">(1$ = {{ exchangeRate.toLocaleString() }}៛)</span>
            </div>

            <div class="inline-flex rounded-lg bg-gray-900 p-0.5 border border-white/10">
              <button type="button" @click="setCheckoutCurrency('USD')"
                :class="[
                  'px-3 py-1 rounded-md text-xs font-bold transition flex items-center gap-1',
                  checkoutCurrency === 'USD'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-gray-400 hover:text-white'
                ]">
                <span>$ USD</span>
              </button>
              <button type="button" @click="setCheckoutCurrency('KHR')"
                :class="[
                  'px-3 py-1 rounded-md text-xs font-bold transition flex items-center gap-1',
                  checkoutCurrency === 'KHR'
                    ? 'bg-[#E1251B] text-white shadow'
                    : 'text-gray-400 hover:text-white'
                ]">
                <span>៛ KHR</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Payment Method Tabs -->
        <div class="p-4 sm:p-5 space-y-4">
          <div class="grid grid-cols-3 gap-2">
            <!-- Cash Tab -->
            <button @click="setPaymentMethod('Cash')" :class="[
              'py-3 px-3 rounded-xl text-xs font-semibold flex flex-col items-center gap-1.5 transition border',
              selectedPaymentMethod === 'Cash'
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500/50'
                : 'bg-gray-800/80 border-white/10 text-gray-300 hover:bg-gray-800'
            ]">
              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6H2.25m0 0v10.5m0 0h.75A.75.75 0 0 1 3.75 17v.75m0-13.25h16.5m0 0v.75a.75.75 0 0 0 .75.75h.75m0 0v10.5m0 0h-.75a.75.75 0 0 0-.75.75v.75m0-13.25H3.75m16.5 13.25H3.75m16.5 0v-10.5M3.75 18.75v-10.5M9 12a3 3 0 1 1 6 0 3 3 0 0 1-6 0Z" />
              </svg>
              <span>{{ t('register.cash') }}</span>
            </button>

            <!-- QR Code Tab (KHQR) -->
            <button @click="setPaymentMethod('QR Code')" :class="[
              'py-3 px-3 rounded-xl text-xs font-semibold flex flex-col items-center gap-1.5 transition border relative',
              selectedPaymentMethod === 'QR Code'
                ? 'bg-red-500/15 border-red-500 text-red-300 ring-1 ring-red-500/50'
                : 'bg-gray-800/80 border-white/10 text-gray-300 hover:bg-gray-800'
            ]">
              <span class="absolute -top-1.5 -right-1 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-red-600 text-white tracking-wider shadow">
                KHQR
              </span>
              <svg class="h-5 w-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 3.75 9.375v-4.5ZM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 13.5 9.375v-4.5Z" />
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="M6.75 6.75h.75v.75h-.75v-.75ZM6.75 16.5h.75v.75h-.75v-.75ZM16.5 6.75h.75v.75h-.75v-.75ZM13.5 13.5h3v3h-3v-3ZM13.5 19.5h3v1.5h-3v-1.5ZM19.5 13.5h1.5v3h-1.5v-3ZM19.5 19.5h1.5v1.5h-1.5v-1.5ZM16.5 16.5h3v3h-3v-3Z" />
              </svg>
              <span>{{ t('register.khqr') }}</span>
            </button>

            <!-- Card Tab -->
            <button @click="setPaymentMethod('Card')" :class="[
              'py-3 px-3 rounded-xl text-xs font-semibold flex flex-col items-center gap-1.5 transition border',
              selectedPaymentMethod === 'Card'
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500/50'
                : 'bg-gray-800/80 border-white/10 text-gray-300 hover:bg-gray-800'
            ]">
              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
              </svg>
              <span>{{ t('register.card') }}</span>
            </button>
          </div>

          <!-- TAB 1: CASH -->
          <div v-if="selectedPaymentMethod === 'Cash'" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-gray-400 mb-1.5">
                {{ t('register.tendered') }} ({{ checkoutCurrency === 'KHR' ? t('common.khr') : t('common.usd') }})
              </label>
              <div class="relative">
                <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-sm font-bold text-gray-400">
                  {{ activeCurrencySymbol }}
                </span>
                <input v-model="amountTendered" type="number" :step="checkoutCurrency === 'KHR' ? '100' : '0.01'" min="0"
                  class="w-full rounded-xl bg-gray-800 pl-8 pr-4 py-2.5 text-lg font-bold text-white ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-500 outline-none" />
              </div>
            </div>

            <!-- Quick Cash Presets (adapted to USD / KHR) -->
            <div class="flex flex-wrap gap-2">
              <button @click="setQuickCash('exact')"
                class="px-2.5 py-1.5 rounded-lg bg-gray-800 text-xs font-medium text-gray-300 hover:bg-gray-700 transition ring-1 ring-white/10">
                {{ t('register.exactAmount') }} ({{ checkoutCurrency === 'KHR' ? `${totalInKHR.toLocaleString()} ៛` : `$${totalInUSD.toFixed(2)}` }})
              </button>
              <template v-if="checkoutCurrency === 'KHR'">
                <button v-for="amt in [5000, 10000, 20000, 50000, 100000]" :key="amt" @click="setQuickCash(amt)"
                  class="px-2.5 py-1.5 rounded-lg bg-gray-800 text-xs font-medium text-gray-300 hover:bg-gray-700 transition ring-1 ring-white/10 font-mono">
                  {{ amt.toLocaleString() }}៛
                </button>
              </template>
              <template v-else>
                <button v-for="amt in [5, 10, 20, 50, 100]" :key="amt" @click="setQuickCash(amt)"
                  class="px-3 py-1.5 rounded-lg bg-gray-800 text-xs font-medium text-gray-300 hover:bg-gray-700 transition ring-1 ring-white/10 font-mono">
                  ${{ amt }}
                </button>
              </template>
            </div>

            <!-- Change Box -->
            <div class="p-3.5 rounded-xl bg-gray-800/70 border border-white/10 flex items-center justify-between">
              <div>
                <p class="text-xs text-gray-400">{{ t('register.changeDue') }}</p>
                <p :class="['text-xl font-black mt-0.5', isCashValid ? 'text-emerald-400' : 'text-red-400']">
                  {{ checkoutCurrency === 'KHR' ? `${Math.round(changeDue).toLocaleString()} ៛` : `$${changeDue.toFixed(2)}` }}
                </p>
              </div>
              <span v-if="!isCashValid" class="text-[11px] text-red-400 bg-red-500/10 px-2 py-1 rounded-md border border-red-500/20">
                {{ currentLocale === 'km' ? 'ប្រាក់មិនគ្រប់គ្រាន់' : 'Amount insufficient' }}
              </span>
              <span v-else class="text-[11px] text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-md border border-emerald-500/20">
                {{ currentLocale === 'km' ? 'គ្រប់គ្រាន់' : 'Ready' }}
              </span>
            </div>
          </div>

          <!-- TAB 2: DYNAMIC BAKONG KHQR CODE (PER-CLIENT ACCOUNT) -->
          <div v-else-if="selectedPaymentMethod === 'QR Code'" class="space-y-3">
            <!-- Authentic KHQR Standee Card -->
            <div class="rounded-2xl bg-white text-gray-900 border border-red-200 overflow-hidden shadow-xl">
              <!-- KHQR Header Banner -->
              <div class="bg-[#E1251B] px-4 py-2.5 text-white flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <div class="bg-white text-[#E1251B] font-black text-xs px-2 py-0.5 rounded tracking-tighter">
                    KHQR
                  </div>
                  <div>
                    <p class="text-xs font-bold leading-none tracking-wide">Bakong Dynamic QR</p>
                    <p class="text-[9px] text-red-100 font-medium">National Bank of Cambodia</p>
                  </div>
                </div>
                <div class="text-right">
                  <span class="text-[10px] font-bold bg-white/20 px-2 py-0.5 rounded-full">
                    {{ checkoutCurrency === 'KHR' ? '៛ KHR (Khmer Riel)' : '$ USD (US Dollar)' }}
                  </span>
                </div>
              </div>

              <!-- Store & Amount Section -->
              <div class="px-5 pt-3 pb-2 text-center border-b border-gray-100">
                <p class="text-xs font-bold text-gray-800 uppercase tracking-wide truncate">
                  {{ khqrData?.merchantName || posState.settings.khqrMerchantName || posState.settings.storeName }}
                </p>
                <div class="mt-1 flex items-baseline justify-center gap-2">
                  <span class="text-2xl font-black text-gray-900 tracking-tight">
                    {{ checkoutCurrency === 'KHR' ? `${totalInKHR.toLocaleString()} ៛` : `$${totalInUSD.toFixed(2)}` }}
                  </span>
                  <span class="text-xs font-semibold text-gray-500">
                    ({{ dualCurrencyConversion }})
                  </span>
                </div>
                <!-- Per-client account indicator -->
                <p class="text-[10.5px] text-gray-500 mt-1 font-mono truncate max-w-xs mx-auto">
                  <span class="text-gray-400">{{ currentLocale === 'km' ? 'ទៅកាន់គណនី:' : 'To Account:' }}</span>
                  <span class="font-bold text-gray-800 ml-1">{{ khqrData?.bakongAccount || (checkoutCurrency === 'KHR' ? (posState.settings.khqrBakongAccountKhr || posState.settings.khqrBakongAccount) : posState.settings.khqrBakongAccount) || 'Store Account' }}</span>
                </p>
                <p class="text-[10px] text-emerald-700 font-medium mt-0.5">
                  ✓ {{ currentLocale === 'km' ? 'ចំនួនលុយគ្រប់ត្រូវបញ្ចូលស្វ័យប្រវត្តិ។ អតិថិជនស្កេនតាម Mobile Banking ដើម្បីបង់ប្រាក់។' : 'Exact money pre-filled. Customer scans with mobile banking to pay.' }}
                </p>
              </div>

              <!-- Dynamic QR Display Area -->
              <div class="p-4 flex flex-col items-center justify-center bg-gray-50/50">
                <!-- Loading State -->
                <div v-if="khqrLoading" class="w-48 h-48 rounded-xl bg-gray-100 border border-gray-200 flex flex-col items-center justify-center gap-2">
                  <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-[#E1251B]"></div>
                  <p class="text-xs text-gray-500 font-medium">{{ currentLocale === 'km' ? 'កំពុងបង្កើត KHQR ជា ' + checkoutCurrency + '...' : 'Generating KHQR in ' + checkoutCurrency + '...' }}</p>
                </div>

                <!-- Success State Overlay -->
                <div v-else-if="khqrPaid" class="w-48 h-48 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-col items-center justify-center gap-2 p-3 text-center">
                  <div class="h-12 w-12 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg">
                    <svg class="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                    </svg>
                  </div>
                  <p class="text-sm font-black text-emerald-800">{{ t('register.paidSuccess') }}</p>
                  <p class="text-[10px] text-emerald-600">{{ t('register.completingSale') }}</p>
                </div>

                <!-- Active QR Code with Central Currency Emblem (Level H Error Corrected) -->
                <div v-else-if="khqrData && khqrData.qr_image" class="relative p-3 bg-white rounded-xl border border-gray-200 shadow-inner group flex items-center justify-center">
                  <img :src="khqrData.qr_image" alt="Dynamic KHQR Code" class="w-52 h-52 object-contain mx-auto block" />

                  <!-- Central Bakong Currency Emblem ($ / ៛) -->
                  <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div class="h-9 w-9 rounded-full bg-[#E1251B]   flex items-center justify-center shadow-md">
                      <span class="text-[#fff] font-black text-sm leading-none select-none">
                        {{ checkoutCurrency === 'KHR' ? '៛' : '$' }}
                      </span>
                    </div>
                  </div>
                </div>

                <!-- Error Fallback -->
                <div v-else class="w-48 h-48 rounded-xl bg-red-50 border border-red-200 flex flex-col items-center justify-center p-3 text-center">
                  <p class="text-xs text-red-600 font-semibold">{{ khqrError || (currentLocale === 'km' ? 'មិនអាចបង្កើត QR បានទេ' : 'Unable to load QR') }}</p>
                  <button @click="fetchDynamicKhqr" class="mt-2 text-xs font-bold text-[#E1251B] underline">
                    {{ t('common.refresh') }}
                  </button>
                </div>

                <!-- Accepted Bank Apps Row -->
                <div class="mt-3 text-center">
                  <p class="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">
                    {{ currentLocale === 'km' ? 'ទទួលស្គាល់គ្រប់កម្មវិធីធនាគារសមាជិកបាគង' : 'Accepts All Bakong Mobile Banking Apps' }}
                  </p>
                  <p class="text-[9.5px] text-gray-400 mt-0.5">
                    ABA Mobile · ACLEDA · Wing · Canadia · Sathapana · Chip Mong · CPBank
                  </p>
                </div>
              </div>

              <!-- Footer Status & Expiration -->
              <div class="bg-gray-100 px-4 py-2 border-t border-gray-200 flex items-center justify-between text-[11px]">
                <div class="flex items-center gap-1.5">
                  <span class="relative flex h-2 w-2">
                    <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span class="text-gray-600 font-medium">
                    {{ t('register.awaitingScan') }} ({{ formatKhqrCountdown(khqrSecondsRemaining) }})
                  </span>
                </div>

                <button @click="fetchDynamicKhqr" class="text-gray-600 hover:text-gray-900 font-semibold flex items-center gap-1 transition">
                  <svg class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                  </svg>
                  <span>{{ t('common.refresh') }}</span>
                </button>
              </div>
            </div>

            <!-- Provider Badge & Test Helper -->
            <div class="flex items-center justify-between text-[10.5px] px-1">
              <span v-if="khqrData?.isLive" class="text-emerald-400 flex items-center gap-1 font-medium">
                ⚡ API KHQR Pro Live ({{ khqrData.bakongAccount }})
              </span>
              <span v-else class="text-amber-400 flex items-center gap-1 font-medium">
                {{ (checkoutCurrency === 'KHR' ? (posState.settings.khqrBakongAccountKhr || posState.settings.khqrBakongAccount) : posState.settings.khqrBakongAccount) ? `✓ ${t('register.dedicatedAccount')} (${checkoutCurrency === 'KHR' ? (posState.settings.khqrBakongAccountKhr || posState.settings.khqrBakongAccount) : posState.settings.khqrBakongAccount})` : `⚠️ ${t('register.setAccountNotice')}` }}
              </span>

              <!-- Test Button -->
              <button @click="simulateTestKhqrPayment" type="button"
                class="text-emerald-400 hover:text-emerald-300 font-semibold underline transition">
                {{ t('register.simulateScan') }}
              </button>
            </div>
          </div>

          <!-- TAB 3: CARD -->
          <div v-else class="text-center py-6 space-y-3">
            <div class="h-16 w-16 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
              <svg class="h-8 w-8 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round"
                  d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
              </svg>
            </div>
            <div>
              <p class="text-sm font-bold text-white">{{ t('register.cardSwipe') }}</p>
              <p class="text-xs text-gray-400 mt-1">{{ t('register.cardReady') }} ({{ checkoutCurrency === 'KHR' ? `${totalInKHR.toLocaleString()} ៛` : `$${totalInUSD.toFixed(2)}` }})</p>
            </div>
          </div>
        </div>
        </div>

        <!-- Checkout Buttons -->
        <div class="px-5 py-3 border-t border-white/10 bg-gray-900/60 flex items-center justify-between gap-3 shrink-0">
          <button @click="closePaymentModal"
            class="px-4 py-2 rounded-xl text-xs font-medium text-gray-400 hover:text-white transition">
            {{ t('common.cancel') }}
          </button>

          <div class="flex items-center gap-2">
            <!-- If KHQR tab: Quick Confirm Button -->
            <button v-if="selectedPaymentMethod === 'QR Code'" @click="completeCheckout"
              class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-xs shadow-lg shadow-emerald-600/25 flex items-center gap-1.5 transition">
              <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
              </svg>
              <span>{{ t('register.confirmPaymentReceived') }}</span>
            </button>

            <!-- Regular Complete Button for Cash & Card -->
            <button v-else @click="completeCheckout" :disabled="!isCashValid"
              class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-xs shadow-lg shadow-emerald-600/25 disabled:opacity-40 disabled:cursor-not-allowed transition">
              {{ t('register.completeAndPrint') }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- RECEIPT MODAL -->
    <div v-if="showReceiptModal && currentOrderReceipt"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
      <div class="bg-white text-gray-900 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-6 font-mono text-xs space-y-4 print:p-0 print:shadow-none print:w-full">

        <!-- Receipt Header -->
        <div class="text-center space-y-1">
          <h2 class="text-base font-black tracking-tight text-gray-900 uppercase">
            {{ posState.settings.storeName }}
          </h2>
          <p class="text-[11px] text-gray-600">{{ posState.settings.branch }}</p>
          <p class="text-[10px] text-gray-500">{{ posState.settings.address }}</p>
          <p class="text-[10px] text-gray-500">Tel: {{ posState.settings.phone }}</p>
        </div>

        <!-- Receipt Meta -->
        <div class="border-t border-b border-dashed border-gray-400 py-2 space-y-1 text-[11px] text-gray-700">
          <div class="flex justify-between">
            <span>{{ t('receipt.receiptNo') }}</span>
            <span class="font-bold">{{ currentOrderReceipt.id }}</span>
          </div>
          <div class="flex justify-between">
            <span>{{ t('receipt.date') }}</span>
            <span>{{ new Date(currentOrderReceipt.timestamp).toLocaleString() }}</span>
          </div>
          <div class="flex justify-between">
            <span>{{ t('receipt.cashier') }}</span>
            <span>{{ currentOrderReceipt.cashier }}</span>
          </div>
          <div class="flex justify-between">
            <span>{{ t('common.currency') }}:</span>
            <span class="font-bold">{{ currentOrderReceipt.currencyCode === 'KHR' || currentOrderReceipt.currency === '៛' ? '៛ Khmer Riel' : '$ US Dollar' }}</span>
          </div>
        </div>

        <!-- Itemized Lines -->
        <div class="space-y-1.5 text-[11px]">
          <div class="flex justify-between font-bold border-b border-gray-300 pb-1 text-gray-800">
            <span>{{ t('receipt.item') }}</span>
            <span>{{ t('receipt.qtyPrice') }}</span>
            <span>{{ t('receipt.total') }}</span>
          </div>
          <div v-for="item in currentOrderReceipt.items" :key="item.id" class="flex justify-between text-gray-800">
            <span class="truncate max-w-[120px]">{{ item.name }}</span>
            <span class="text-gray-600">{{ item.quantity }} × {{ formatReceiptPrice(item.price) }}</span>
            <span class="font-semibold">{{ formatReceiptPrice(item.subtotal) }}</span>
          </div>
        </div>

        <!-- Totals -->
        <div class="border-t border-dashed border-gray-400 pt-2 space-y-1 text-[11px]">
          <div class="flex justify-between text-gray-700">
            <span>{{ t('receipt.subtotal') }}</span>
            <span>{{ formatReceiptPrice(currentOrderReceipt.subtotal) }}</span>
          </div>
          <div v-if="currentOrderReceipt.discount > 0" class="flex justify-between text-emerald-700">
            <span>{{ t('receipt.discount') }}</span>
            <span>-{{ formatReceiptPrice(currentOrderReceipt.discount) }}</span>
          </div>
          <div class="flex justify-between text-gray-700">
            <span>{{ t('receipt.tax') }} ({{ posState.settings.taxRate }}%):</span>
            <span>{{ formatReceiptPrice(currentOrderReceipt.tax) }}</span>
          </div>
          <div class="flex justify-between font-black text-sm border-t border-gray-800 pt-1 text-gray-950">
            <span>{{ t('receipt.grandTotal') }}</span>
            <span>{{ formatReceiptPrice(currentOrderReceipt.total) }}</span>
          </div>
          <div class="flex justify-between text-gray-700 pt-1">
            <span>{{ t('receipt.paymentMethod') }}</span>
            <span class="font-bold">{{ currentOrderReceipt.paymentMethod === 'QR Code' || currentOrderReceipt.paymentMethod === 'KHQR' ? 'Bakong KHQR' : currentOrderReceipt.paymentMethod }}</span>
          </div>
          <div class="flex justify-between text-gray-700">
            <span>{{ t('receipt.amountPaid') }}</span>
            <span>{{ formatReceiptPrice(currentOrderReceipt.amountTendered) }}</span>
          </div>
          <div class="flex justify-between text-gray-700">
            <span>{{ t('receipt.change') }}</span>
            <span>{{ formatReceiptPrice(currentOrderReceipt.change) }}</span>
          </div>
        </div>

        <!-- Receipt Footer Note -->
        <div class="border-t border-dashed border-gray-400 pt-3 text-center text-[10px] text-gray-600 whitespace-pre-line">
          {{ posState.settings.receiptFooter || t('receipt.thankYou') }}
        </div>

        <!-- Barcode simulation -->
        <div class="pt-2 text-center">
          <div class="inline-block tracking-widest text-[9px] text-gray-400 font-mono">
            ||||| | |||| ||| ||||||| | ||| || |||
          </div>
          <p class="text-[9px] text-gray-500 font-mono mt-0.5">{{ currentOrderReceipt.id }}</p>
        </div>

        <!-- Action Buttons (Hidden on Print) -->
        <div class="pt-2 flex gap-2 print:hidden">
          <button @click="printReceipt"
            class="flex-1 py-2.5 rounded-xl bg-gray-900 text-white font-sans font-semibold text-xs hover:bg-gray-800 transition flex items-center justify-center gap-1.5">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M6.72 13.829c-.24-1.077-.384-2.18-.384-3.329 0-4.108 3.32-7.5 7.5-7.5s7.5 3.392 7.5 7.5c0 1.15-.144 2.252-.384 3.329M3.75 16.5h16.5m-15 0v3.75a1.5 1.5 0 0 0 1.5 1.5h10.5a1.5 1.5 0 0 0 1.5-1.5V16.5m-13.5 0h13.5" />
            </svg>
            {{ t('receipt.printReceipt') }}
          </button>
          <button @click="closeReceipt"
            class="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white font-sans font-semibold text-xs hover:bg-emerald-500 transition">
            {{ t('register.newSale') }}
          </button>
        </div>

      </div>
    </div>

  </div>
</template>

<style scoped>
@media print {
  body * {
    visibility: hidden;
  }
  .print\:p-0, .print\:p-0 * {
    visibility: visible;
  }
  .print\:p-0 {
    position: absolute;
    left: 0;
    top: 0;
    width: 80mm;
    margin: 0;
    padding: 10px !important;
  }
}
</style>
