import { ref, computed } from 'vue'
import { posState } from './posStorage'

// Stored language preference (default: 'km' for Khmer, or 'en' for English)
const storedLocale = localStorage.getItem('systempos_locale') || 'km'
export const currentLocale = ref(storedLocale)

// User manual override for viewing currency (null = follow language: km -> KHR, en -> USD)
const manualCurrency = ref(localStorage.getItem('systempos_currency') || null)

export const viewingCurrency = computed({
  get() {
    if (manualCurrency.value) return manualCurrency.value
    return currentLocale.value === 'km' ? 'KHR' : 'USD'
  },
  set(val) {
    manualCurrency.value = val
    if (val) {
      localStorage.setItem('systempos_currency', val)
    } else {
      localStorage.removeItem('systempos_currency')
    }
  }
})

export function setLocale(lang) {
  if (lang === 'km' || lang === 'en') {
    currentLocale.value = lang
    localStorage.setItem('systempos_locale', lang)
    // Synchronize document language attribute
    document.documentElement.lang = lang
  }
}

export function toggleLocale() {
  setLocale(currentLocale.value === 'km' ? 'en' : 'km')
}

export function toggleViewingCurrency() {
  viewingCurrency.value = viewingCurrency.value === 'USD' ? 'KHR' : 'USD'
}

/**
 * Format any USD price value into current active display currency
 * @param {number|string} valUSD - Numeric value in USD
 * @param {'USD'|'KHR'} [forcedCurrency] - Optional explicit currency
 */
export function formatCurrency(valUSD, forcedCurrency = null) {
  const num = parseFloat(valUSD) || 0
  const rate = parseFloat(posState.settings.khrExchangeRate) || 4100
  const curr = forcedCurrency || viewingCurrency.value

  if (curr === 'KHR') {
    const khrVal = Math.round(num * rate)
    return `${khrVal.toLocaleString()} ៛`
  }
  return `$${num.toFixed(2)}`
}

/**
 * Format an order total or amount taking into account original payment currency
 */
export function formatOrderAmount(order, field = 'total', targetCurrency = null) {
  if (!order) return '$0.00'
  const rate = parseFloat(order.exchangeRate) || parseFloat(posState.settings.khrExchangeRate) || 4100
  const curr = targetCurrency || viewingCurrency.value

  const isOrderOriginallyKHR = order.currencyCode === 'KHR' || order.currency === '៛'

  // Retrieve raw values
  let valUSD = 0
  let valKHR = 0

  if (field === 'total') {
    if (order.totalUSD != null) {
      valUSD = order.totalUSD
      valKHR = order.totalKHR || Math.round(valUSD * rate)
    } else if (isOrderOriginallyKHR) {
      valKHR = order.total
      valUSD = valKHR / rate
    } else {
      valUSD = order.total
      valKHR = Math.round(valUSD * rate)
    }
  } else if (field === 'subtotal') {
    valUSD = order.subtotalUSD != null ? order.subtotalUSD : (isOrderOriginallyKHR ? order.subtotal / rate : order.subtotal)
    valKHR = order.subtotalKHR != null ? order.subtotalKHR : Math.round(valUSD * rate)
  } else if (field === 'tax') {
    valUSD = order.taxUSD != null ? order.taxUSD : (isOrderOriginallyKHR ? order.tax / rate : order.tax)
    valKHR = order.taxKHR != null ? order.taxKHR : Math.round(valUSD * rate)
  } else if (field === 'discount') {
    valUSD = order.discountUSD != null ? order.discountUSD : (isOrderOriginallyKHR ? order.discount / rate : order.discount)
    valKHR = order.discountKHR != null ? order.discountKHR : Math.round(valUSD * rate)
  } else if (field === 'amountTendered') {
    valUSD = isOrderOriginallyKHR ? (order.amountTendered / rate) : order.amountTendered
    valKHR = isOrderOriginallyKHR ? order.amountTendered : Math.round(order.amountTendered * rate)
  } else if (field === 'change') {
    valUSD = isOrderOriginallyKHR ? (order.change / rate) : order.change
    valKHR = isOrderOriginallyKHR ? order.change : Math.round(order.change * rate)
  }

  if (curr === 'KHR') {
    return `${Math.round(valKHR).toLocaleString()} ៛`
  }
  return `$${valUSD.toFixed(2)}`
}

// Translations Dictionary
export const translations = {
  en: {
    // Navigation
    nav: {
      posTerminal: 'POS Terminal',
      stationActive: 'Station Active',
      register: 'Cashier Register',
      products: 'Products & Stock',
      sales: 'Sales & Receipts',
      income: 'Income & Profit',
      settings: 'Store Settings',
      theme: 'Theme',
      language: 'Language',
      signOut: 'Sign Out',
      ownerOnly: 'Owner'
    },
    // Role & RBAC (Merchant vs Staff on same account)
    role: {
      merchant: 'Merchant',
      merchantBadge: 'Owner Mode',
      staff: 'Staff',
      staffBadge: 'Cashier Mode',
      activeRole: 'Active Role',
      switchRole: 'Switch Role',
      switchToStaff: 'Switch to Staff Mode',
      switchToMerchant: 'Unlock Merchant Mode',
      staffModeActive: 'Staff Mode Active',
      staffDesc: 'Income & Settings are hidden for cashier operations.',
      merchantDesc: 'Full access to all POS features, Income & Store Settings.',
      enterPinPrompt: 'Enter Merchant PIN to unlock owner access:',
      pinPlaceholder: 'Enter 4-digit PIN',
      unlockBtn: 'Unlock Merchant',
      switchToStaffBtn: 'Switch to Staff',
      invalidPin: 'Incorrect PIN. Please try again.',
      merchantPinSetting: 'Merchant Security PIN',
      merchantPinDesc: 'Protected PIN used to secure Income and Store Settings from staff.',
      accessRestricted: 'Access Restricted: Merchant (Owner) mode required.',
      lowStockWarning: 'Low Stock Alert (< 5 units)',
      lowStockBadge: 'Low Stock',
      createNewPin: 'Forgot PIN? (Owner Password Required)',
      forgotPinPrompt: 'Forgot PIN? (Owner Password Required)',
      resetPinTitle: 'Owner Verification & PIN Reset',
      resetPinDesc: 'Only the store owner can reset the PIN by verifying their master account password.',
      accountPasswordLabel: 'Owner Account Login Password',
      newPinLabel: 'New Security PIN (4-6 digits)',
      confirmNewPinLabel: 'Confirm New PIN',
      saveNewPinBtn: 'Verify Password & Save PIN',
      backToPinLogin: 'Back to PIN Entry',
      pinMismatch: 'New PINs do not match.',
      pinTooShort: 'PIN must be between 4 and 6 numeric digits.',
      pinResetSuccess: 'Security PIN created successfully! Owner mode active.'
    },
    // Common
    common: {
      search: 'Search',
      all: 'All',
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      print: 'Print',
      refresh: 'Refresh',
      delete: 'Delete',
      edit: 'Edit',
      confirm: 'Confirm',
      loading: 'Loading...',
      actions: 'Actions',
      units: 'units',
      status: 'Status',
      yes: 'Yes',
      no: 'No',
      currency: 'Currency',
      exchangeRate: 'Exchange Rate',
      usd: 'US Dollar',
      khr: 'Khmer Riel'
    },
    // POS Register
    register: {
      title: 'Cashier Register',
      barcodeActive: 'Auto Wedge Active',
      barcodeConnected: 'Barcode to PC Connected',
      barcodeDisconnected: 'Scanner Ready',
      barcodePlaceholder: 'Scan barcode or type code + Enter...',
      searchPlaceholder: 'Search product by name or barcode (Press Enter to scan)...',
      allCategories: 'All Categories',
      cartEmpty: 'Cart is empty',
      cartEmptyDesc: 'Scan a product barcode or tap any item to start sale',
      hold: 'Hold',
      heldOrders: 'Held Orders',
      recall: 'Recall',
      clearCart: 'Clear',
      subtotal: 'Subtotal',
      discount: 'Discount',
      tax: 'Tax',
      totalPayable: 'Total Payable',
      charge: 'Charge',
      paymentCheckout: 'Payment Checkout',
      selectPaymentMethod: 'Select Payment Method',
      cash: 'Cash',
      khqr: 'Bakong KHQR',
      card: 'Card',
      exactAmount: 'Exact Amount',
      tendered: 'Amount Tendered',
      changeDue: 'Change Due',
      completeAndPrint: 'Complete & Print Receipt',
      confirmPaymentReceived: 'Confirm Payment Received',
      awaitingScan: 'Awaiting scan',
      simulateScan: 'Simulate Scan & Pay',
      dedicatedAccount: 'Dedicated Store QR',
      setAccountNotice: 'Configure your bank account in Settings',
      paidSuccess: 'Paid Successfully!',
      completingSale: 'Completing order & printing receipt...',
      cardSwipe: 'Swipe, Insert or Tap Card',
      cardReady: 'Ready on external POS card terminal',
      newSale: 'New Sale'
    },
    // Receipts
    receipt: {
      title: 'RECEIPT',
      receiptNo: 'Receipt #:',
      date: 'Date:',
      cashier: 'Cashier:',
      item: 'Item',
      qtyPrice: 'Qty × Price',
      total: 'Total',
      subtotal: 'Subtotal:',
      discount: 'Discount:',
      tax: 'Tax:',
      grandTotal: 'TOTAL:',
      paymentMethod: 'Payment Method:',
      amountPaid: 'Amount Paid:',
      change: 'Change:',
      printReceipt: 'Print Receipt',
      reprintReceipt: 'Reprint Receipt',
      thankYou: 'Thank you for shopping!\nPlease retain receipt for returns.'
    },
    // Sales & Orders
    orders: {
      title: 'Sales & Order History',
      subtitle: 'Review completed customer transactions and reprint thermal receipts',
      today: 'Today',
      week: 'Last 7 Days',
      allTime: 'All Time',
      periodRevenue: 'Period Revenue',
      totalOrders: 'Total Orders',
      avgBasket: 'Average Basket',
      searchOrders: 'Search orders by ID, product, payment method...',
      orderId: 'Order ID',
      dateTime: 'Date & Time',
      itemsSold: 'Items Sold',
      payment: 'Payment',
      noOrders: 'No orders recorded for this timeframe.',
      viewCurrency: 'View in'
    },
    // Products
    products: {
      title: 'Products & Stock Inventory',
      subtitle: 'Manage catalog, cost & selling prices, barcodes and stock levels',
      addProduct: 'Add New Product',
      editProduct: 'Edit Product',
      deleteConfirm: 'Are you sure you want to delete this product?',
      searchPlaceholder: 'Search products by name, category or barcode...',
      productName: 'Product Name',
      category: 'Category',
      costPrice: 'Cost Price',
      sellingPrice: 'Selling Price',
      profitMargin: 'Profit Margin',
      stockLevel: 'Stock Level',
      barcode: 'Barcode',
      inStock: 'In Stock',
      lowStock: 'Low Stock',
      outOfStock: 'Out of Stock',
      image: 'Image'
    },
    // Income & Profit
    income: {
      title: 'Income & Profit Analytics',
      subtitle: 'Track daily, monthly, and yearly income by calculating selling price minus cost price',
      enterPin: 'Enter Owner PIN to unlock analytics',
      unlockBtn: 'Unlock Analytics',
      setupPin: 'Setup Owner PIN',
      changePin: 'Change PIN',
      privateBadge: 'Private & Locked',
      totalRevenue: 'Total Revenue',
      totalCost: 'Total Cost of Goods (COGS)',
      netIncome: 'Net Income (Profit)',
      profitMargin: 'Profit Margin',
      avgPerOrder: 'Average Income / Order',
      topProducts: 'Top Performing Products by Income',
      unitProfit: 'Unit Profit',
      dailyTrend: 'Income Timeline',
      timeframe1Day: '1 Day (Today)',
      timeframe1Month: '1 Month',
      timeframe3Months: '3 Months',
      timeframe6Months: '6 Months',
      timeframe1Year: '1 Year',
      timeframeAll: 'All Time'
    },
    // Settings
    settings: {
      title: 'Store Settings & Configuration',
      subtitle: 'Customize store profile, receipt layout, cashier credentials and KHQR accounts',
      storeProfile: 'Store Profile',
      storeName: 'Store / Mart Name',
      branch: 'Branch / Outlet #',
      address: 'Store Address',
      phone: 'Store Contact Phone',
      currencySettings: 'Currency & Regional Settings',
      currencySymbol: 'Currency Symbol',
      taxRate: 'Default Sales Tax / VAT (%)',
      cashierName: 'Active Cashier Name',
      khqrSection: 'Client KHQR Payment Account',
      khqrDesc: 'Configure your store own Bakong bank account. Customer KHQR payments will be credited directly to your bank account with exact money.',
      bakongAccount: 'Bakong Account ID / Phone / Bank Account',
      merchantName: 'Merchant Store Name on KHQR',
      merchantCity: 'Merchant City',
      acquiringBank: 'Acquiring Bank',
      exchangeRateLabel: 'USD to Khmer Riel Exchange Rate (៛ / $1 USD)',
      defaultCurrency: 'Default Payment Currency',
      receiptFooter: 'Receipt Footer Message',
      saveSettings: 'Save Settings',
      resetDefaults: 'Reset to Defaults',
      saveSuccess: 'Settings saved successfully!'
    }
  },
  km: {
    // Navigation
    nav: {
      posTerminal: 'ប្រព័ន្ធលក់ទំនិញ POS',
      stationActive: 'កំពុងដំណើរការ',
      register: 'បញ្ជរគិតលុយ (POS)',
      products: 'ទំនិញ & ស្តុក',
      sales: 'ប្រវត្តិការលក់ & វិក្កយបត្រ',
      income: 'ចំណូល & ប្រាក់ចំណេញ',
      settings: 'ការកំណត់ហាង',
      theme: 'ផ្ទៃពណ៌',
      language: 'ភាសា',
      signOut: 'ចាកចេញ',
      ownerOnly: 'ម្ចាស់ហាង'
    },
    // Role & RBAC (Merchant vs Staff on same account)
    role: {
      merchant: 'ម្ចាស់ហាង',
      merchantBadge: 'សិទ្ធិម្ចាស់ហាង',
      staff: 'បុគ្គលិក',
      staffBadge: 'សិទ្ធិអ្នកគិតលុយ',
      activeRole: 'តួនាទីសកម្ម',
      switchRole: 'ប្តូរតួនាទី',
      switchToStaff: 'ប្តូរទៅសិទ្ធិបុគ្គលិក (Staff)',
      switchToMerchant: 'បើកសិទ្ធិម្ចាស់ហាង (Merchant)',
      staffModeActive: 'កំពុងស្ថិតក្នុងសិទ្ធិបុគ្គលិក',
      staffDesc: 'ទំព័រចំណូល និងការកំណត់ត្រូវបានលាក់សម្រាប់សុវត្ថិភាព។',
      merchantDesc: 'មានសិទ្ធិពេញលេញមើលចំណូល ប្រាក់ចំណេញ និងការកំណត់ហាង។',
      enterPinPrompt: 'សូមបញ្ចូលលេខកូដសម្ងាត់ (PIN) ដើម្បីបើកសិទ្ធិម្ចាស់ហាង៖',
      pinPlaceholder: 'បញ្ចូលលេខកូដ ៤ ខ្ទង់',
      unlockBtn: 'បើកសិទ្ធិម្ចាស់ហាង',
      switchToStaffBtn: 'ប្តូរទៅសិទ្ធិបុគ្គលិក',
      invalidPin: 'លេខកូដ PIN មិនត្រឹមត្រូវទេ! សូមព្យាយាមម្តងទៀត។',
      merchantPinSetting: 'លេខកូដសម្ងាត់ម្ចាស់ហាង (Merchant PIN)',
      merchantPinDesc: 'លេខកូដសម្ងាត់សម្រាប់ការពារទំព័រចំណូល និងការកំណត់ពីបុគ្គលិក។',
      accessRestricted: 'ទំព័រនេះត្រូវបានកម្រិតសម្រាប់តែម្ចាស់ហាងប៉ុណ្ណោះ។',
      lowStockWarning: 'ការព្រមានទំនិញជិតអស់ស្តុក (< ៥ ចំនួន)',
      lowStockBadge: 'ជិតអស់ស្តុក',
      createNewPin: 'ភ្លេចលេខកូដ? (តម្រូវឱ្យមានពាក្យសម្ងាត់ម្ចាស់)',
      forgotPinPrompt: 'ភ្លេចលេខកូដ? (តម្រូវឱ្យមានពាក្យសម្ងាត់ម្ចាស់)',
      resetPinTitle: 'ផ្ទៀងផ្ទាត់ម្ចាស់ហាង & កំណត់ PIN ថ្មី',
      resetPinDesc: 'មានតែម្ចាស់ហាងដែលមានពាក្យសម្ងាត់គណនីប៉ុណ្ណោះ ទើបអាចប្តូរ ឬកំណត់លេខកូដ PIN ថ្មីបាន។',
      accountPasswordLabel: 'ពាក្យសម្ងាត់គណនីម្ចាស់ហាង',
      newPinLabel: 'លេខកូដសម្ងាត់ PIN ថ្មី (៤-៦ ខ្ទង់)',
      confirmNewPinLabel: 'បញ្ជាក់លេខកូដ PIN ថ្មី',
      saveNewPinBtn: 'ផ្ទៀងផ្ទាត់ពាក្យសម្ងាត់ & រក្សាទុក PIN ថ្មី',
      backToPinLogin: 'ត្រឡប់ទៅវាយលេខកូដ PIN',
      pinMismatch: 'លេខកូដ PIN ថ្មីទាំងពីរមិនដូចគ្នាទេ។',
      pinTooShort: 'លេខកូដ PIN ត្រូវមានពី ៤ ទៅ ៦ ខ្ទង់ (លេខសុទ្ធ)។',
      pinResetSuccess: 'បានបង្កើតលេខកូដ PIN ថ្មីដោយជោគជ័យ! បើកសិទ្ធិម្ចាស់ហាងរួចរាល់។'
    },
    // Common
    common: {
      search: 'ស្វែងរក',
      all: 'ទាំងអស់',
      save: 'រក្សាទុក',
      cancel: 'បោះបង់',
      close: 'បិទ',
      print: 'បោះពុម្ព',
      refresh: 'ផ្ទុកឡើងវិញ',
      delete: 'លុប',
      edit: 'កែសម្រួល',
      confirm: 'បញ្ជាក់',
      loading: 'កំពុងដំណើរការ...',
      actions: 'សកម្មភាព',
      units: 'ឯកតា',
      status: 'ស្ថានភាព',
      yes: 'បាទ/ចាស',
      no: 'ទេ',
      currency: 'រូបិយប័ណ្ណ',
      exchangeRate: 'អត្រាប្តូរប្រាក់',
      usd: 'ដុល្លារអាមេរិក ($)',
      khr: 'ប្រាក់រៀលខ្មែរ (៛)'
    },
    // POS Register
    register: {
      title: 'បញ្ជរគិតលុយ (POS)',
      barcodeActive: 'ម៉ាស៊ីនស្កេនរួចរាល់',
      barcodeConnected: 'បានភ្ជាប់កម្មវិធី Barcode to PC',
      barcodeDisconnected: 'ម៉ាស៊ីនស្កេនដំណើរការ',
      barcodePlaceholder: 'ស្កេនបាកូដ ឬវាយលេខកូដ + Enter...',
      searchPlaceholder: 'ស្វែងរកទំនិញតាមឈ្មោះ ឬបាកូដ (ចុច Enter ដើម្បីស្កេន)...',
      allCategories: 'គ្រប់ប្រភេទ',
      cartEmpty: 'មិនទាន់មានទំនិញក្នុងកន្ត្រកទេ',
      cartEmptyDesc: 'សូមស្កេនបាកូដ ឬចុចលើទំនិញដើម្បីចាប់ផ្តើមគិតលុយ',
      hold: 'ផ្អាកការលក់',
      heldOrders: 'ការលក់ដែលបានផ្អាក',
      recall: 'ទាញយកមកវិញ',
      clearCart: 'សម្អាតកន្ត្រក',
      subtotal: 'សរុបរង',
      discount: 'បញ្ចុះតម្លៃ',
      tax: 'ពន្ធ (VAT)',
      totalPayable: 'ទឹកប្រាក់ត្រូវទូទាត់សរុប',
      charge: 'គិតលុយ',
      paymentCheckout: 'ការទូទាត់ប្រាក់',
      selectPaymentMethod: 'ជ្រើសរើសវិធីសាស្ត្របង់ប្រាក់',
      cash: 'សាច់ប្រាក់សុទ្ធ',
      khqr: 'ស្កេន Bakong KHQR',
      card: 'កាតធនាគារ',
      exactAmount: 'ចំនួនលុយគ្រប់',
      tendered: 'ប្រាក់បានទទួល',
      changeDue: 'ប្រាក់អាប់',
      completeAndPrint: 'បញ្ចប់ការលក់ & បោះពុម្ពវិក្កយបត្រ',
      confirmPaymentReceived: 'បញ្ជាក់ថាបានទទួលប្រាក់រួចរាល់',
      awaitingScan: 'រង់ចាំអតិថិជនស្កេន',
      simulateScan: 'សាកល្បងស្កេនបង់ប្រាក់',
      dedicatedAccount: 'គណនី KHQR ផ្ទាល់របស់ហាង',
      setAccountNotice: 'សូមកំណត់គណនីធនាគារក្នុងទំព័រការកំណត់',
      paidSuccess: 'បង់ប្រាក់ជោគជ័យ!',
      completingSale: 'កំពុងបញ្ចប់ការលក់ & បោះពុម្ពវិក្កយបត្រ...',
      cardSwipe: 'អូស ឬស៊កកាតធនាគារ',
      cardReady: 'រង់ចាំលើម៉ាស៊ីនឆូតកាតខាងក្រៅ',
      newSale: 'ការលក់ថ្មី'
    },
    // Receipts
    receipt: {
      title: 'វិក្កយបត្រ',
      receiptNo: 'លេខវិក្កយបត្រ:',
      date: 'កាលបរិច្ឆេទ:',
      cashier: 'អ្នកគិតលុយ:',
      item: 'មុខទំនិញ',
      qtyPrice: 'ចំនួន × តម្លៃ',
      total: 'សរុប',
      subtotal: 'សរុបរង:',
      discount: 'បញ្ចុះតម្លៃ:',
      tax: 'ពន្ធ:',
      grandTotal: 'សរុបរួម:',
      paymentMethod: 'វិធីសាស្ត្របង់ប្រាក់:',
      amountPaid: 'ប្រាក់បានទទួល:',
      change: 'ប្រាក់អាប់:',
      printReceipt: 'បោះពុម្ពវិក្កយបត្រ',
      reprintReceipt: 'បោះពុម្ពឡើងវិញ',
      thankYou: 'សូមអរគុណចំពោះការទិញទំនិញ!\nសូមរក្សាទុកវិក្កយបត្រនេះ។'
    },
    // Sales & Orders
    orders: {
      title: 'ប្រវត្តិការលក់ & វិក្កយបត្រ',
      subtitle: 'ពិនិត្យមើលប្រតិបត្តិការលក់ទាំងអស់ និងបោះពុម្ពវិក្កយបត្រឡើងវិញ',
      today: 'ថ្ងៃនេះ',
      week: '៧ ថ្ងៃចុងក្រោយ',
      allTime: 'ទាំងអស់',
      periodRevenue: 'ចំណូលសរុប',
      totalOrders: 'ចំនួនការលក់សរុប',
      avgBasket: 'មធ្យមភាគក្នុងមួយការលក់',
      searchOrders: 'ស្វែងរកវិក្កយបត្រតាមលេខកូដ ទំនិញ វិធីបង់ប្រាក់...',
      orderId: 'លេខវិក្កយបត្រ',
      dateTime: 'កាលបរិច្ឆេទ & ម៉ោង',
      itemsSold: 'ទំនិញដែលបានលក់',
      payment: 'ការបង់ប្រាក់',
      noOrders: 'មិនមានទិន្នន័យការលក់សម្រាប់ចន្លោះពេលនេះទេ',
      viewCurrency: 'បង្ហាញជា'
    },
    // Products
    products: {
      title: 'ទំនិញ & ស្តុកក្នុងហាង',
      subtitle: 'គ្រប់គ្រងបញ្ជីទំនិញ តម្លៃដើម តម្លៃលក់ បាកូដ និងចំនួនស្តុក',
      addProduct: 'បន្ថែមទំនិញថ្មី',
      editProduct: 'កែសម្រួលទំនិញ',
      deleteConfirm: 'តើអ្នកពិតជាចង់លុបទំនិញនេះមែនទេ?',
      searchPlaceholder: 'ស្វែងរកតាមឈ្មោះទំនិញ ប្រភេទ ឬបាកូដ...',
      productName: 'ឈ្មោះទំនិញ',
      category: 'ប្រភេទ',
      costPrice: 'តម្លៃដើម (Cost)',
      sellingPrice: 'តម្លៃលក់ (Price)',
      profitMargin: 'ប្រាក់ចំណេញ (%)',
      stockLevel: 'ចំនួនក្នុងស្តុក',
      barcode: 'បាកូដ',
      inStock: 'មានក្នុងស្តុក',
      lowStock: 'ជិតអស់ពីស្តុក',
      outOfStock: 'អស់ពីស្តុក',
      image: 'រូបភាព'
    },
    // Income & Profit
    income: {
      title: 'របាយការណ៍ចំណូល & ប្រាក់ចំណេញ',
      subtitle: 'តាមដានចំណូលប្រចាំថ្ងៃ ខែ ឆ្នាំ ដោយគណនាដកតម្លៃដើមពីតម្លៃលក់',
      enterPin: 'បញ្ចូលលេខកូដសម្ងាត់ (PIN)',
      unlockBtn: 'បើកមើលទិន្នន័យ',
      setupPin: 'កំណត់លេខសម្ងាត់ដំបូង',
      changePin: 'ប្តូរលេខសម្ងាត់',
      privateBadge: 'ទិន្នន័យសម្ងាត់ (ចាក់សោ)',
      totalRevenue: 'ចំណូលលក់សរុប (Revenue)',
      totalCost: 'ថ្លៃដើមទំនិញសរុប (COGS)',
      netIncome: 'ប្រាក់ចំណេញសុទ្ធ (Net Profit)',
      profitMargin: 'អត្រាចំណេញ (%)',
      avgPerOrder: 'មធ្យមភាគចំណេញ / ការលក់',
      topProducts: 'ទំនិញដែលរកចំណេញបានច្រើនជាងគេ',
      unitProfit: 'ចំណេញក្នុង១ឯកតា',
      dailyTrend: 'ក្រាហ្វិកចំណូលតាមពេលវេលា',
      timeframe1Day: '១ ថ្ងៃ (ថ្ងៃនេះ)',
      timeframe1Month: '១ ខែ',
      timeframe3Months: '៣ ខែ',
      timeframe6Months: '៦ ខែ',
      timeframe1Year: '១ ឆ្នាំ',
      timeframeAll: 'ទាំងអស់'
    },
    // Settings
    settings: {
      title: 'ការកំណត់ហាង & ប្រព័ន្ធ',
      subtitle: 'កំណត់ព័ត៌មានហាង វិក្កយបត្រ ឈ្មោះអ្នកគិតលុយ និងគណនី KHQR',
      storeProfile: 'ព័ត៌មានហាង',
      storeName: 'ឈ្មោះហាង / ម៉ាត',
      branch: 'សាខា / សាខាលេខ',
      address: 'អាសយដ្ឋានហាង',
      phone: 'លេខទូរស័ព្ទទាក់ទង',
      currencySettings: 'ការកំណត់រូបិយប័ណ្ណ & តំបន់',
      currencySymbol: 'និមិត្តសញ្ញារូបិយប័ណ្ណ',
      taxRate: 'អត្រាពន្ធលក់ / VAT (%)',
      cashierName: 'ឈ្មោះអ្នកគិតលុយ',
      khqrSection: 'គណនីទូទាត់ប្រាក់ Bakong KHQR របស់ហាង',
      khqrDesc: 'កំណត់គណនីបាគងរបស់ហាងអ្នកផ្ទាល់។ ការបង់ប្រាក់ KHQR របស់អតិថិជននឹងត្រូវផ្ទេរចូលគណនីរបស់អ្នកផ្ទាល់ជាមួយនឹងចំនួនទឹកប្រាក់គ្រប់។',
      bakongAccount: 'គណនី Bakong ID / លេខទូរស័ព្ទ / គណនីធនាគារ',
      merchantName: 'ឈ្មោះហាងលើ KHQR',
      merchantCity: 'ទីក្រុង / ខេត្ត',
      acquiringBank: 'ធនាគារដែលទទួលប្រាក់',
      exchangeRateLabel: 'អត្រាប្តូរប្រាក់ ដុល្លារ ទៅ រៀល (៛ / $1 ដុល្លារ)',
      defaultCurrency: 'រូបិយប័ណ្ណទូទាត់លំនាំដើម',
      receiptFooter: 'សារនៅខាងក្រោមវិក្កយបត្រ',
      saveSettings: 'រក្សាទុកការកំណត់',
      resetDefaults: 'កំណត់ទៅដូចដើម',
      saveSuccess: 'បានរក្សាទុកការកំណត់ដោយជោគជ័យ!'
    }
  }
}


export function t(path, fallback = '') {
  const lang = currentLocale.value === 'km' ? 'km' : 'en'
  const keys = path.split('.')
  let current = translations[lang]

  for (const k of keys) {
    if (current && typeof current === 'object' && k in current) {
      current = current[k]
    } else {
      let fallbackCurrent = translations['en']
      for (const fk of keys) {
        if (fallbackCurrent && typeof fallbackCurrent === 'object' && fk in fallbackCurrent) {
          fallbackCurrent = fallbackCurrent[fk]
        } else {
          return fallback || path
        }
      }
      return fallbackCurrent || fallback || path
    }
  }

  return current || fallback || path
}
