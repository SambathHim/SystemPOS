import { reactive, watch } from 'vue'
import api, { getBackendBaseUrl } from './api'
import { getAccessToken } from './token'

export function formatImageUrl(url) {
  if (!url) return 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300&auto=format&fit=crop&q=80'
  if (url.startsWith('/uploads')) {
    return `${getBackendBaseUrl()}${url}`
  }
  return url
}

export function getCurrentUserId() {
  try {
    const rawUser = localStorage.getItem('user')
    if (rawUser) {
      const user = typeof rawUser === 'string' && rawUser.startsWith('{') ? JSON.parse(rawUser) : rawUser
      if (user.id || user._id) return String(user.id || user._id)
    }
    const token = getAccessToken()
    if (token && token.includes('.')) {
      const base64Url = token.split('.')[1]
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      )
      const payload = JSON.parse(jsonPayload)
      return String(payload.sub || payload.id || 'default')
    }
  } catch (e) {
    // Ignore decoding errors
  }
  return 'default'
}

function getUserStorageKey(suffix) {
  return `mart_pos_${suffix}_${getCurrentUserId()}`
}

// Initial realistic mart products template for instant out-of-the-box demo
const DEFAULT_PRODUCTS = [
  {
    id: 'prod_1',
    name: 'Coca Cola Original 330ml',
    category: 'Beverages',
    price: 1.25,
    cost: 0.70,
    stock: 48,
    barcode: '8850024101124',
    image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_2',
    name: 'Red Bull Energy Drink 250ml',
    category: 'Beverages',
    price: 2.00,
    cost: 1.20,
    stock: 24,
    barcode: '9002490100070',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_3',
    name: 'Mineral Water 500ml',
    category: 'Beverages',
    price: 0.60,
    cost: 0.25,
    stock: 80,
    barcode: '8850024900109',
    image: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_4',
    name: 'Lay\'s Classic Potato Chips',
    category: 'Snacks',
    price: 1.75,
    cost: 0.95,
    stock: 32,
    barcode: '028400043816',
    image: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_5',
    name: 'Oreo Chocolate Sandwich Cookies',
    category: 'Snacks',
    price: 1.50,
    cost: 0.85,
    stock: 40,
    barcode: '044000032029',
    image: 'https://images.unsplash.com/photo-1582293041079-7814c2f12063?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_6',
    name: 'KitKat 4-Finger Milk Chocolate',
    category: 'Snacks',
    price: 1.20,
    cost: 0.65,
    stock: 18,
    barcode: '7613035889378',
    image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_7',
    name: 'Fresh Whole Milk 1L',
    category: 'Dairy',
    price: 2.50,
    cost: 1.80,
    stock: 15,
    barcode: '9300601245678',
    image: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_8',
    name: 'Greek Yogurt Vanilla 150g',
    category: 'Dairy',
    price: 1.80,
    cost: 1.10,
    stock: 20,
    barcode: '8934567890123',
    image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_9',
    name: 'Instant Ramen Noodles Spicy',
    category: 'Pantry',
    price: 0.90,
    cost: 0.45,
    stock: 65,
    barcode: '8801043003018',
    image: 'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_10',
    name: 'Fresh Toast White Bread',
    category: 'Bakery',
    price: 1.95,
    cost: 1.10,
    stock: 12,
    barcode: '8851023405678',
    image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_11',
    name: 'Fresh Red Gala Apples (1kg)',
    category: 'Fresh',
    price: 3.50,
    cost: 2.20,
    stock: 16,
    barcode: '2001234567890',
    image: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'prod_12',
    name: 'Toothpaste Fresh Mint 120g',
    category: 'Personal Care',
    price: 2.20,
    cost: 1.30,
    stock: 25,
    barcode: '8850006324510',
    image: 'https://images.unsplash.com/photo-1559671089-63c65e8a5b1c?w=300&auto=format&fit=crop&q=80'
  }
]

const DEFAULT_SETTINGS = {
  storeName: 'City Express Mart',
  branch: 'Main City Branch #01',
  address: '123 Boulevard Avenue, Downtown',
  phone: '+1 (555) 234-5678',
  currency: '$',
  taxRate: 7, // 7%
  cashierName: 'Cashier 01',
  receiptFooter: 'Thank you for shopping at City Express Mart!\nPlease retain this receipt for return within 3 days.',
  incomePin: '',
  merchantPin: '',
  needsPinSetup: false,
  isOAuthAccount: false,
  activeRole: 'staff',
  khqrBakongAccount: '',
  khqrBakongAccountKhr: '',
  khqrMerchantName: '',
  khqrMerchantCity: 'Phnom Penh',
  khqrBank: 'BAKONG',
  khrExchangeRate: 4100,
  defaultPaymentCurrency: 'USD'
}

// Load storage helper
function loadUserStorage(suffix, fallback) {
  try {
    const raw = localStorage.getItem(getUserStorageKey(suffix))
    return raw ? JSON.parse(raw) : fallback
  } catch (e) {
    return fallback
  }
}

// Reactive store
export const posState = reactive({
  products: loadUserStorage('products', DEFAULT_PRODUCTS),
  orders: loadUserStorage('orders', []),
  settings: loadUserStorage('settings', DEFAULT_SETTINGS),
  cart: loadUserStorage('cart', []),
  activeRole: loadUserStorage('activeRole', 'staff'),
  isLoading: false
})

// Persistence watchers keyed to current user
watch(
  () => posState.products,
  (val) => localStorage.setItem(getUserStorageKey('products'), JSON.stringify(val)),
  { deep: true }
)

watch(
  () => posState.orders,
  (val) => localStorage.setItem(getUserStorageKey('orders'), JSON.stringify(val)),
  { deep: true }
)

watch(
  () => posState.settings,
  (val) => localStorage.setItem(getUserStorageKey('settings'), JSON.stringify(val)),
  { deep: true }
)

watch(
  () => posState.activeRole,
  (val) => localStorage.setItem(getUserStorageKey('activeRole'), JSON.stringify(val))
)

watch(
  () => posState.cart,
  (val) => localStorage.setItem(getUserStorageKey('cart'), JSON.stringify(val)),
  { deep: true }
)

export async function syncFromBackend() {
  const token = getAccessToken()
  if (!token) return

  posState.isLoading = true
  try {
    const [productsRes, ordersRes, settingsRes] = await Promise.allSettled([
      api.get('/products'),
      api.get('/orders'),
      api.get('/settings')
    ])

    if (productsRes.status === 'fulfilled' && productsRes.value?.data?.data) {
      const serverProducts = productsRes.value.data.data.map(p => ({
        ...p,
        image: formatImageUrl(p.image)
      }))
      posState.products = serverProducts
    }

    if (ordersRes.status === 'fulfilled' && ordersRes.value?.data?.data) {
      posState.orders = ordersRes.value.data.data
    }

    if (settingsRes.status === 'fulfilled' && settingsRes.value?.data?.data) {
      posState.settings = { ...posState.settings, ...settingsRes.value.data.data }
    }
  } catch (e) {
    console.warn('Backend sync failed, using local user store state:', e.message)
  } finally {
    posState.isLoading = false
  }
}

// Run sync if user has token
if (localStorage.getItem('accessToken')) {
  syncFromBackend()
}

// Dedicated Thermal Receipt Printer
export function printThermalReceipt(receipt, storeSettings) {
  if (!receipt) return

  const printWindow = window.open('', '_blank', 'width=420,height=650')
  if (!printWindow) {
    window.print()
    return
  }

  const settings = storeSettings || posState.settings || {}
  const receiptCurr = receipt.currency || (receipt.currencyCode === 'KHR' ? '៛' : (settings.currency || '$'))
  const isKhr = receiptCurr === '៛' || receipt.currencyCode === 'KHR'
  const rate = parseFloat(receipt.exchangeRate) || parseFloat(settings.khrExchangeRate) || 4100

  // Accurate price formatting for items & lines
  const fmtItemPrice = (item) => {
    if (isKhr) {
      const price = item.priceKHR != null ? item.priceKHR : Math.round((parseFloat(item.price) || 0) * rate)
      return `${Math.round(price).toLocaleString()} ៛`
    }
    const price = item.priceUSD != null ? item.priceUSD : (parseFloat(item.price) || 0)
    return `$${price.toFixed(2)}`
  }

  const fmtItemSubtotal = (item) => {
    if (isKhr) {
      const sub = item.subtotalKHR != null ? item.subtotalKHR : Math.round((parseFloat(item.subtotal || (item.price * item.quantity)) || 0) * rate)
      return `${Math.round(sub).toLocaleString()} ៛`
    }
    const sub = item.subtotalUSD != null ? item.subtotalUSD : (parseFloat(item.subtotal || (item.price * item.quantity)) || 0)
    return `$${sub.toFixed(2)}`
  }

  const fmtTotal = (val) => {
    const num = parseFloat(val) || 0
    if (isKhr) {
      return `${Math.round(num).toLocaleString()} ៛`
    }
    return `$${num.toFixed(2)}`
  }

  const itemsHtml = (receipt.items || []).map(item => `
    <div style="display: flex; justify-content: space-between; margin-bottom: 4px; font-size: 11px;">
      <span style="max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${item.name}</span>
      <span style="color: #444;">${item.quantity} × ${fmtItemPrice(item)}</span>
      <span style="font-weight: 600;">${fmtItemSubtotal(item)}</span>
    </div>
  `).join('')

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Receipt - ${receipt.id || receipt.orderId}</title>
        <style>
          @page { size: 80mm auto; margin: 3mm; }
          body {
            font-family: 'Khmer OS Siemreap', 'Battambang', 'Segoe UI', Tahoma, monospace, sans-serif;
            font-size: 11px;
            color: #111;
            background: #fff;
            margin: 0;
            padding: 8px;
            width: 72mm;
            line-height: 1.4;
          }
          .center { text-align: center; }
          .bold { font-weight: bold; }
          .divider { border-top: 1px dashed #555; margin: 8px 0; }
          .row { display: flex; justify-content: space-between; margin-bottom: 3px; font-size: 11px; }
          .total-row { display: flex; justify-content: space-between; font-size: 13px; font-weight: 900; border-top: 1px solid #111; padding-top: 5px; margin-top: 5px; }
          .footer { font-size: 9px; text-align: center; color: #555; white-space: pre-line; margin-top: 10px; }
          .barcode { text-align: center; font-size: 9px; letter-spacing: 2px; margin-top: 8px; color: #666; font-family: monospace; }
        </style>
      </head>
      <body>
        <div class="center bold" style="font-size: 14px; text-transform: uppercase;">
          ${settings.storeName || 'City Express Mart'}
        </div>
        <div class="center" style="font-size: 10px; color: #444;">
          ${settings.branch || ''}
        </div>
        <div class="center" style="font-size: 9px; color: #666;">
          ${settings.address || ''}<br/>
          Tel: ${settings.phone || ''}
        </div>

        <div class="divider"></div>

        <div class="row">
          <span>${isKhr ? 'លេខវិក្កយបត្រ (Receipt #):' : 'Receipt #:'}</span>
          <span class="bold">${receipt.id || receipt.orderId}</span>
        </div>
        <div class="row">
          <span>${isKhr ? 'កាលបរិច្ឆេទ (Date):' : 'Date:'}</span>
          <span>${new Date(receipt.timestamp || Date.now()).toLocaleString()}</span>
        </div>
        <div class="row">
          <span>${isKhr ? 'អ្នកគិតលុយ (Cashier):' : 'Cashier:'}</span>
          <span>${receipt.cashier || 'Cashier'}</span>
        </div>

        <div class="divider"></div>

        <div class="row bold" style="border-bottom: 1px solid #ccc; padding-bottom: 3px;">
          <span>${isKhr ? 'មុខទំនិញ' : 'Item'}</span>
          <span>${isKhr ? 'ចំនួន × តម្លៃ' : 'Qty × Price'}</span>
          <span>${isKhr ? 'សរុប' : 'Total'}</span>
        </div>

        ${itemsHtml}

        <div class="divider"></div>

        <div class="row">
          <span>${isKhr ? 'សរុបរង (Subtotal):' : 'Subtotal:'}</span>
          <span>${isKhr ? fmtTotal(receipt.subtotalKHR != null ? receipt.subtotalKHR : (receipt.currencyCode === 'KHR' ? receipt.subtotal : receipt.subtotal * rate)) : fmtTotal(receipt.subtotalUSD != null ? receipt.subtotalUSD : (receipt.currencyCode === 'KHR' ? receipt.subtotal / rate : receipt.subtotal))}</span>
        </div>
        ${(parseFloat(receipt.discount) || 0) > 0 ? `
          <div class="row" style="color: #15803d;">
            <span>${isKhr ? 'បញ្ចុះតម្លៃ (Discount):' : 'Discount:'}</span>
            <span>-${isKhr ? fmtTotal(receipt.discountKHR != null ? receipt.discountKHR : (receipt.currencyCode === 'KHR' ? receipt.discount : receipt.discount * rate)) : fmtTotal(receipt.discountUSD != null ? receipt.discountUSD : (receipt.currencyCode === 'KHR' ? receipt.discount / rate : receipt.discount))}</span>
          </div>
        ` : ''}
        <div class="row">
          <span>${isKhr ? `ពន្ធ (Tax ${settings.taxRate || 0}%):` : `Tax (${settings.taxRate || 0}%):`}</span>
          <span>${isKhr ? fmtTotal(receipt.taxKHR != null ? receipt.taxKHR : (receipt.currencyCode === 'KHR' ? receipt.tax : receipt.tax * rate)) : fmtTotal(receipt.taxUSD != null ? receipt.taxUSD : (receipt.currencyCode === 'KHR' ? receipt.tax / rate : receipt.tax))}</span>
        </div>
        <div class="total-row">
          <span>${isKhr ? 'សរុបរួម (TOTAL):' : 'TOTAL:'}</span>
          <span>${isKhr ? fmtTotal(receipt.totalKHR != null ? receipt.totalKHR : (receipt.currencyCode === 'KHR' ? receipt.total : receipt.total * rate)) : fmtTotal(receipt.totalUSD != null ? receipt.totalUSD : (receipt.currencyCode === 'KHR' ? receipt.total / rate : receipt.total))}</span>
        </div>
        <div class="row" style="margin-top: 5px;">
          <span>${isKhr ? 'វិធីបង់ប្រាក់:' : 'Payment Method:'}</span>
          <span class="bold">${receipt.paymentMethod === 'QR Code' || receipt.paymentMethod === 'KHQR' ? 'Bakong KHQR' : receipt.paymentMethod || 'Cash'}</span>
        </div>
        <div class="row">
          <span>${isKhr ? 'ប្រាក់បានទទួល:' : 'Amount Paid:'}</span>
          <span>${fmtTotal(receipt.amountTendered || receipt.total)}</span>
        </div>
        <div class="row">
          <span>${isKhr ? 'ប្រាក់អាប់:' : 'Change Due:'}</span>
          <span>${fmtTotal(receipt.change || 0)}</span>
        </div>

        <div class="divider"></div>

        <div class="footer">
          ${settings.receiptFooter || (isKhr ? 'សូមអរគុណចំពោះការទិញទំនិញ!\nសូមរក្សាទុកវិក្កយបត្រនេះ។' : 'Thank you for shopping!\nPlease retain receipt for return.')}
        </div>

        <div class="barcode">
          ||||| | |||| ||| ||||||| | ||| || |||<br/>
          ${receipt.id || receipt.orderId}
        </div>

        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 500);
          };
        <\/script>
      </body>
    </html>
  `)
  printWindow.document.close()
}

export const posService = {
  sync: syncFromBackend,

  clearUserState() {
    posState.products = []
    posState.orders = []
    posState.cart = []
    posState.settings = { ...DEFAULT_SETTINGS }
    posState.activeRole = 'staff'
    localStorage.setItem(getUserStorageKey('activeRole'), JSON.stringify('staff'))
  },

  async uploadPhoto(file) {
    if (!file) return null
    const formData = new FormData()
    formData.append('file', file)
    const config = {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    }
    try {
      const { data } = await api.post('/files/upload-s3', formData, config)
      return data.fullUrl || data.url
    } catch (s3Err) {
      console.warn('S3 upload failed, falling back to local upload:', s3Err?.response?.data?.message || s3Err.message)
      try {
        const { data } = await api.post('/files/upload', formData, config)
        return data.fullUrl || data.url
      } catch (err) {
        console.error('Error uploading photo to backend:', err)
        return null
      }
    }
  },

  getProducts() {
    return posState.products
  },

  getCategories() {
    const set = new Set(posState.products.map(p => p.category).filter(Boolean))
    return ['All', ...Array.from(set)]
  },

  async addProduct(productData) {
    let finalImageUrl = productData.image || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300&auto=format&fit=crop&q=80'

    if (productData.imageFile) {
      const uploadedUrl = await this.uploadPhoto(productData.imageFile)
      if (uploadedUrl) {
        finalImageUrl = formatImageUrl(uploadedUrl)
      }
    }

    const newProduct = {
      id: 'prod_' + Date.now(),
      name: productData.name.trim(),
      category: productData.category?.trim() || 'General',
      price: parseFloat(productData.price) || 0,
      cost: parseFloat(productData.cost) || 0,
      stock: parseInt(productData.stock, 10) || 0,
      barcode: productData.barcode?.trim() || String(Math.floor(100000000000 + Math.random() * 900000000000)),
      image: finalImageUrl
    }

    posState.products.unshift(newProduct)

    try {
      const { data } = await api.post('/products', {
        name: newProduct.name,
        category: newProduct.category,
        price: newProduct.price,
        cost: newProduct.cost,
        stock: newProduct.stock,
        barcode: newProduct.barcode,
        image: newProduct.image,
        customId: newProduct.id
      })
      if (data?.data?.id) {
        newProduct.id = data.data.id
        newProduct._id = data.data._id
      }
    } catch (err) {
      console.warn('Product saved locally, backend sync warning:', err.message)
    }

    return newProduct
  },

  async updateProduct(id, updatedFields) {
    let finalImageUrl = updatedFields.image

    if (updatedFields.imageFile) {
      const uploadedUrl = await this.uploadPhoto(updatedFields.imageFile)
      if (uploadedUrl) {
        finalImageUrl = formatImageUrl(uploadedUrl)
      }
    }

    const index = posState.products.findIndex(p => p.id === id || p._id === id)
    if (index !== -1) {
      const merged = {
        ...posState.products[index],
        ...updatedFields,
        ...(finalImageUrl ? { image: finalImageUrl } : {}),
        price: parseFloat(updatedFields.price) || 0,
        cost: parseFloat(updatedFields.cost) || 0,
        stock: parseInt(updatedFields.stock, 10) || 0
      }
      delete merged.imageFile
      posState.products[index] = merged

      try {
        await api.put(`/products/${id}`, {
          name: merged.name,
          category: merged.category,
          price: merged.price,
          cost: merged.cost,
          stock: merged.stock,
          barcode: merged.barcode,
          image: merged.image
        })
      } catch (err) {
        console.warn('Product updated locally, backend sync warning:', err.message)
      }

      return posState.products[index]
    }
    return null
  },

  async deleteProduct(id) {
    const index = posState.products.findIndex(p => p.id === id || p._id === id)
    if (index !== -1) {
      posState.products.splice(index, 1)

      try {
        await api.delete(`/products/${id}`)
      } catch (err) {
        console.warn('Product deleted locally, backend sync warning:', err.message)
      }
      return true
    }
    return false
  },

  async deleteProductsBulk(ids = []) {
    const cleanIds = Array.isArray(ids) ? ids.map(String).filter(Boolean) : []
    if (cleanIds.length === 0) return 0

    const idSet = new Set(cleanIds)
    const beforeCount = posState.products.length
    posState.products = posState.products.filter(
      p => !idSet.has(String(p.id)) && !idSet.has(String(p._id))
    )
    const removedCount = beforeCount - posState.products.length

    try {
      await api.post('/products/bulk-delete', { ids: cleanIds })
    } catch (err) {
      console.warn('Products deleted locally, backend bulk delete warning:', err.message)
    }
    return removedCount
  },

  addToCart(product) {
    const existing = posState.cart.find(item => item.id === product.id)
    if (existing) {
      existing.quantity += 1
      existing.subtotal = parseFloat((existing.quantity * existing.price).toFixed(2))
    } else {
      posState.cart.push({
        id: product.id,
        name: product.name,
        price: product.price,
        cost: product.cost || 0,
        image: product.image,
        barcode: product.barcode,
        quantity: 1,
        subtotal: product.price
      })
    }
  },

  updateCartQuantity(productId, quantity) {
    const index = posState.cart.findIndex(item => item.id === productId)
    if (index !== -1) {
      if (quantity <= 0) {
        posState.cart.splice(index, 1)
      } else {
        posState.cart[index].quantity = quantity
        posState.cart[index].subtotal = parseFloat((quantity * posState.cart[index].price).toFixed(2))
      }
    }
  },

  removeFromCart(productId) {
    const index = posState.cart.findIndex(item => item.id === productId)
    if (index !== -1) {
      posState.cart.splice(index, 1)
    }
  },

  clearCart() {
    posState.cart = []
  },

  async createOrder(orderData) {
    const orderId = 'ORD-' + Math.floor(10000 + Math.random() * 90000)
    const rate = parseFloat(orderData.exchangeRate) || parseFloat(posState.settings.khrExchangeRate) || 4100
    const code = String(orderData.currencyCode || (orderData.currency === '៛' ? 'KHR' : 'USD')).toUpperCase()
    const sym = orderData.currency || (code === 'KHR' ? '៛' : '$')

    const rawItems = JSON.parse(JSON.stringify(orderData.items || []))
    const formattedItems = rawItems.map(item => ({
      id: item.id || item.productId,
      name: item.name,
      price: parseFloat(item.price) || 0,
      cost: parseFloat(item.cost) || 0,
      quantity: parseInt(item.quantity, 10) || 1,
      subtotal: parseFloat((item.subtotal || item.price * item.quantity).toFixed(2)),
      priceUSD: item.priceUSD != null ? parseFloat(item.priceUSD) : (code === 'KHR' ? parseFloat(((item.price || 0) / rate).toFixed(2)) : parseFloat(item.price || 0)),
      priceKHR: item.priceKHR != null ? Math.round(item.priceKHR) : (code === 'KHR' ? Math.round(item.price || 0) : Math.round((item.price || 0) * rate)),
      subtotalUSD: item.subtotalUSD != null ? parseFloat(item.subtotalUSD) : (code === 'KHR' ? parseFloat(((item.subtotal || item.price * item.quantity) / rate).toFixed(2)) : parseFloat((item.price * item.quantity).toFixed(2))),
      subtotalKHR: item.subtotalKHR != null ? Math.round(item.subtotalKHR) : (code === 'KHR' ? Math.round(item.subtotal || item.price * item.quantity) : Math.round((item.price * item.quantity) * rate)),
      image: item.image || '',
      barcode: item.barcode || ''
    }))

    const computedTotalUSD = orderData.totalUSD != null ? parseFloat(orderData.totalUSD) : (code === 'KHR' ? parseFloat(((orderData.total || 0) / rate).toFixed(2)) : parseFloat(orderData.total || 0))
    const computedTotalKHR = orderData.totalKHR != null ? Math.round(orderData.totalKHR) : (code === 'KHR' ? Math.round(orderData.total || 0) : Math.round((orderData.total || 0) * rate))

    const computedSubtotalUSD = orderData.subtotalUSD != null ? parseFloat(orderData.subtotalUSD) : (code === 'KHR' ? parseFloat(((orderData.subtotal || 0) / rate).toFixed(2)) : parseFloat(orderData.subtotal || 0))
    const computedSubtotalKHR = orderData.subtotalKHR != null ? Math.round(orderData.subtotalKHR) : (code === 'KHR' ? Math.round(orderData.subtotal || 0) : Math.round((orderData.subtotal || 0) * rate))

    const computedTaxUSD = orderData.taxUSD != null ? parseFloat(orderData.taxUSD) : (code === 'KHR' ? parseFloat(((orderData.tax || 0) / rate).toFixed(2)) : parseFloat(orderData.tax || 0))
    const computedTaxKHR = orderData.taxKHR != null ? Math.round(orderData.taxKHR) : (code === 'KHR' ? Math.round(orderData.tax || 0) : Math.round((orderData.tax || 0) * rate))

    const computedDiscountUSD = orderData.discountUSD != null ? parseFloat(orderData.discountUSD) : (code === 'KHR' ? parseFloat(((orderData.discount || 0) / rate).toFixed(2)) : parseFloat(orderData.discount || 0))
    const computedDiscountKHR = orderData.discountKHR != null ? Math.round(orderData.discountKHR) : (code === 'KHR' ? Math.round(orderData.discount || 0) : Math.round((orderData.discount || 0) * rate))

    const newOrder = {
      id: orderId,
      orderId,
      timestamp: new Date().toISOString(),
      items: formattedItems,
      subtotal: parseFloat((orderData.subtotal || 0).toFixed(2)),
      discount: parseFloat((orderData.discount || 0).toFixed(2)),
      tax: parseFloat((orderData.tax || 0).toFixed(2)),
      total: parseFloat((orderData.total || 0).toFixed(2)),
      paymentMethod: orderData.paymentMethod || 'Cash',
      currency: sym,
      currencyCode: code,
      exchangeRate: rate,
      totalUSD: computedTotalUSD,
      totalKHR: computedTotalKHR,
      subtotalUSD: computedSubtotalUSD,
      subtotalKHR: computedSubtotalKHR,
      taxUSD: computedTaxUSD,
      taxKHR: computedTaxKHR,
      discountUSD: computedDiscountUSD,
      discountKHR: computedDiscountKHR,
      amountTendered: parseFloat(orderData.amountTendered || orderData.total || 0),
      change: parseFloat(orderData.change || 0),
      cashier: posState.settings.cashierName || 'Cashier',
      status: 'Completed'
    }

    // Automatically decrement product stock in local inventory
    newOrder.items.forEach(cartItem => {
      const product = posState.products.find(p => p.id === cartItem.id)
      if (product) {
        product.stock = Math.max(0, product.stock - cartItem.quantity)
      }
    })

    posState.orders.unshift(newOrder)
    this.clearCart()

    try {
      const { data } = await api.post('/orders', {
        items: newOrder.items,
        subtotal: newOrder.subtotal,
        discount: newOrder.discount,
        tax: newOrder.tax,
        total: newOrder.total,
        paymentMethod: newOrder.paymentMethod,
        currency: newOrder.currency,
        currencyCode: newOrder.currencyCode,
        exchangeRate: newOrder.exchangeRate,
        totalUSD: newOrder.totalUSD,
        totalKHR: newOrder.totalKHR,
        subtotalUSD: newOrder.subtotalUSD,
        subtotalKHR: newOrder.subtotalKHR,
        taxUSD: newOrder.taxUSD,
        taxKHR: newOrder.taxKHR,
        discountUSD: newOrder.discountUSD,
        discountKHR: newOrder.discountKHR,
        amountTendered: newOrder.amountTendered,
        change: newOrder.change,
        cashier: newOrder.cashier
      })
      if (data?.data?.id) {
        newOrder.id = data.data.id
        newOrder.orderId = data.data.id
      }
    } catch (err) {
      console.warn('Order saved locally, backend sync warning:', err.message)
    }

    return newOrder
  },

  async updateSettings(newSettings) {
    Object.assign(posState.settings, newSettings)

    try {
      await api.put('/settings', newSettings)
    } catch (err) {
      console.warn('Settings updated locally, backend sync warning:', err.message)
    }
  },

  async resetToDefaults() {
    try {
      await Promise.allSettled([
        api.post('/products/seed'),
        api.post('/settings/reset')
      ])
      await syncFromBackend()
    } catch (err) {
      console.warn('Backend reset error:', err.message)
    }
  },

  async verifyIncomePin(inputPin) {
    const res = await this.switchToMerchant(inputPin)
    return res.success
  },

  async setIncomePin(newPin, ownerPassword) {
    return await this.resetOwnerPin(newPin, ownerPassword)
  },

  getActiveRole() {
    return posState.activeRole || 'staff'
  },

  isMerchant() {
    return this.getActiveRole() === 'merchant'
  },

  isStaff() {
    return this.getActiveRole() === 'staff'
  },

  switchToStaff() {
    posState.activeRole = 'staff'
    localStorage.setItem(getUserStorageKey('activeRole'), JSON.stringify('staff'))
    return { success: true }
  },

  async switchToMerchant(pin) {
    const input = String(pin || '').trim()
    if (!input) return { success: false, message: 'PIN is required' }

    // 1. Online verification with backend (checks actual configured PIN or owner master account password)
    try {
      const { data } = await api.post('/settings/verify-pin', { pin: input })
      if (data?.success && data?.verified) {
        posState.activeRole = 'merchant'
        localStorage.setItem(getUserStorageKey('activeRole'), JSON.stringify('merchant'))
        return { success: true, unlockedWithPassword: Boolean(data.unlockedWithPassword) }
      }
    } catch (err) {
      const errMsg = err.response?.data?.message
      if (errMsg) {
        return { success: false, message: errMsg }
      }
    }

    return { success: false, message: 'Incorrect PIN' }
  },

  async setupInitialPin(newPin) {
    const pin = String(newPin || '').trim()
    if (!/^\d{4,6}$/.test(pin)) {
      return { success: false, message: 'PIN must be 4 to 6 numeric digits' }
    }
    try {
      const { data } = await api.post('/settings/setup-pin', { newPin: pin })
      if (data?.success) {
        posState.settings.needsPinSetup = false
        posState.activeRole = 'merchant'
        localStorage.setItem(getUserStorageKey('activeRole'), JSON.stringify('merchant'))
        return { success: true }
      }
      return { success: false, message: data?.message || 'Failed to create PIN' }
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Failed to create PIN'
      }
    }
  },

  async resetOwnerPin(newPin, password) {
    const pin = String(newPin || '').trim()
    try {
      const { data } = await api.post('/settings/reset-pin', { newPin: pin, password })
      if (data?.success) {
        posState.activeRole = 'merchant'
        localStorage.setItem(getUserStorageKey('activeRole'), JSON.stringify('merchant'))
        return { success: true }
      }
      return { success: false, message: data?.message || 'Failed to update PIN' }
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || err.message || 'Failed to reset PIN'
      }
    }
  },

  normalizeCurrency(curr) {
    if (!curr) return 'USD'
    const c = String(curr).trim().toUpperCase()
    return (c === '៛' || c === 'KHR' || c.includes('RIEL')) ? 'KHR' : 'USD'
  },

  convertCurrency(amount, fromCurrency, toCurrency, exchangeRate = 4000) {
    const num = parseFloat(amount) || 0
    const from = this.normalizeCurrency(fromCurrency)
    const to = this.normalizeCurrency(toCurrency)
    const rate = parseFloat(exchangeRate) || 4000

    if (from === to) return num
    return to === 'KHR' ? num * rate : num / rate
  },

  async refundOrder(orderId, pin, reason = '') {
    try {
      const { data } = await api.post(`/orders/${encodeURIComponent(orderId)}/refund`, { pin, reason })
      if (data?.success) {
        const idx = posState.orders.findIndex(o => o.id === orderId || o.orderId === orderId || o._id === orderId)
        if (idx !== -1) {
          const refundedOrder = posState.orders[idx]
          posState.orders[idx] = {
            ...refundedOrder,
            status: 'Refunded',
            refundReason: reason,
            refundedAt: data.data?.refundedAt || new Date().toISOString()
          }
          // Restore local reactive stock counters immediately to match backend
          ;(refundedOrder.items || []).forEach(item => {
            const qty = parseInt(item.quantity, 10) || 0
            if (qty <= 0) return
            const prod = posState.products.find(p =>
              String(p.id) === String(item.id) ||
              (item.barcode && String(p.barcode) === String(item.barcode)) ||
              (p._id && String(p._id) === String(item.id))
            )
            if (prod) {
              prod.stock = (parseInt(prod.stock, 10) || 0) + qty
            }
          })
        }
        return { success: true, message: data.message, data: data.data }
      }
      return { success: false, message: data?.message || 'Refund failed' }
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || err.message || 'Refund failed'
      }
    }
  },

  calculateIncome(timeframe = '1month') {
    const now = new Date()
    let startDate = new Date()

    if (timeframe === 'today' || timeframe === '1day') {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
    } else if (timeframe === '1month') {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    } else if (timeframe === '3months') {
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
    } else if (timeframe === '6months') {
      startDate = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000)
    } else if (timeframe === '1year') {
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
    } else if (timeframe === 'all') {
      startDate = new Date(0)
    } else {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    }

    const defaultRate = parseFloat(posState.settings.khrExchangeRate) || 4100

    // Build product cost lookup map (products are stocked with wholesale cost in USD)
    const productCostMap = new Map()
    posState.products.forEach(p => {
      const costVal = parseFloat(p.cost) || 0
      if (p.id) productCostMap.set(String(p.id), costVal)
      if (p._id) productCostMap.set(String(p._id), costVal)
      if (p.barcode) productCostMap.set(String(p.barcode), costVal)
      if (p.name) productCostMap.set(p.name.toLowerCase().trim(), costVal)
    })

    const filteredOrders = posState.orders.filter(o => {
      if (o.status === 'Refunded' || o.status === 'Cancelled') return false
      const orderTime = new Date(o.timestamp).getTime()
      return !isNaN(orderTime) && orderTime >= startDate.getTime()
    })

    let totalRevenue = 0
    let totalCost = 0
    const productProfits = new Map()
    const timelineMap = new Map()

    filteredOrders.forEach(order => {
      const orderDate = new Date(order.timestamp)
      const orderRate = parseFloat(order.exchangeRate) || defaultRate
      const isKhrOrder =
        order.currencyCode === 'KHR' ||
        order.currency === '៛' ||
        String(order.currency).toUpperCase() === 'KHR' ||
        (!order.currencyCode && parseFloat(order.total) > 500)

      const yyyy = orderDate.getFullYear()
      const mm = String(orderDate.getMonth() + 1).padStart(2, '0')
      const dd = String(orderDate.getDate()).padStart(2, '0')

      let timeKey = ''
      if (timeframe === 'today' || timeframe === '1day') {
        timeKey = `${String(orderDate.getHours()).padStart(2, '0')}:00`
      } else if (timeframe === '1month' || timeframe === '3months') {
        timeKey = `${yyyy}-${mm}-${dd}`
      } else {
        timeKey = `${yyyy}-${mm}`
      }

      let orderRawRevenue = 0
      let orderCost = 0

      ;(order.items || []).forEach(item => {
        const qty = parseInt(item.quantity, 10) || 1

        // 1. Resolve unit selling price in USD base
        let unitPriceUSD = 0
        if (item.priceUSD != null && !isNaN(parseFloat(item.priceUSD))) {
          unitPriceUSD = parseFloat(item.priceUSD)
        } else if (isKhrOrder || parseFloat(item.price) > 500) {
          unitPriceUSD = (parseFloat(item.price) || 0) / orderRate
        } else {
          unitPriceUSD = parseFloat(item.price) || 0
        }

        // 2. Resolve wholesale unit cost in USD base
        let unitCostUSD = parseFloat(item.cost)
        if (isNaN(unitCostUSD) || unitCostUSD === 0) {
          unitCostUSD =
            productCostMap.get(String(item.id)) ??
            productCostMap.get(String(item.barcode)) ??
            productCostMap.get(item.name?.toLowerCase?.()?.trim?.()) ?? 0
        }
        // If cost was stored in KHR (e.g. > 500 for a KHR order), normalize to USD
        if (unitCostUSD > 500 && isKhrOrder) {
          unitCostUSD = unitCostUSD / orderRate
        }

        const rev = unitPriceUSD * qty
        const cogs = unitCostUSD * qty
        const profit = rev - cogs

        orderRawRevenue += rev
        orderCost += cogs

        const productKey = String(item.id || item._id || item.name || 'Unnamed Product')
        if (!productProfits.has(productKey)) {
          productProfits.set(productKey, {
            name: item.name || 'Unnamed Product',
            category: item.category || 'General',
            unitsSold: 0,
            revenue: 0,
            cost: 0,
            profit: 0,
            unitPrice: unitPriceUSD,
            unitCost: unitCostUSD,
            unitProfit: unitPriceUSD - unitCostUSD,
            image: item.image || ''
          })
        }
        const pEntry = productProfits.get(productKey)
        pEntry.unitsSold += qty
        pEntry.revenue += rev
        pEntry.cost += cogs
        pEntry.profit += profit
        pEntry.unitPrice = unitPriceUSD
        pEntry.unitCost = unitCostUSD
        pEntry.unitProfit = unitPriceUSD - unitCostUSD
      })

      // Discount normalization
      let discountUSD = 0
      if (order.discountUSD != null && !isNaN(parseFloat(order.discountUSD))) {
        discountUSD = parseFloat(order.discountUSD)
      } else if (isKhrOrder) {
        discountUSD = (parseFloat(order.discount) || 0) / orderRate
      } else {
        discountUSD = parseFloat(order.discount) || 0
      }

      const netOrderRevenue = Math.max(0, orderRawRevenue - discountUSD)
      totalRevenue += netOrderRevenue
      totalCost += orderCost

      if (!timelineMap.has(timeKey)) {
        timelineMap.set(timeKey, { date: timeKey, revenue: 0, cost: 0, income: 0, count: 0 })
      }
      const tEntry = timelineMap.get(timeKey)
      tEntry.revenue += netOrderRevenue
      tEntry.cost += orderCost
      tEntry.income += (netOrderRevenue - orderCost)
      tEntry.count += 1
    })

    const totalIncome = totalRevenue - totalCost
    const profitMargin = totalRevenue > 0 ? (totalIncome / totalRevenue) * 100 : 0
    const totalOrdersCount = filteredOrders.length
    const averageIncomePerOrder = totalOrdersCount > 0 ? (totalIncome / totalOrdersCount) : 0

    const topProducts = Array.from(productProfits.values())
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 15)
      .map(p => ({
        ...p,
        revenue: parseFloat(p.revenue.toFixed(2)),
        cost: parseFloat(p.cost.toFixed(2)),
        profit: parseFloat(p.profit.toFixed(2)),
        unitPrice: parseFloat(p.unitPrice.toFixed(2)),
        unitCost: parseFloat(p.unitCost.toFixed(2)),
        unitProfit: parseFloat(p.unitProfit.toFixed(2)),
        margin: p.revenue > 0 ? parseFloat(((p.profit / p.revenue) * 100).toFixed(1)) : 0
      }))

    const timeline = Array.from(timelineMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(t => ({
        ...t,
        revenue: parseFloat(t.revenue.toFixed(2)),
        cost: parseFloat(t.cost.toFixed(2)),
        income: parseFloat(t.income.toFixed(2))
      }))

    return {
      timeframe,
      exchangeRate: defaultRate,
      totalRevenue: parseFloat(totalRevenue.toFixed(2)),
      totalCost: parseFloat(totalCost.toFixed(2)),
      totalIncome: parseFloat(totalIncome.toFixed(2)),
      totalRevenueUSD: parseFloat(totalRevenue.toFixed(2)),
      totalCostUSD: parseFloat(totalCost.toFixed(2)),
      totalIncomeUSD: parseFloat(totalIncome.toFixed(2)),
      totalRevenueKHR: Math.round(totalRevenue * defaultRate),
      totalCostKHR: Math.round(totalCost * defaultRate),
      totalIncomeKHR: Math.round(totalIncome * defaultRate),
      profitMargin: parseFloat(profitMargin.toFixed(1)),
      totalOrdersCount,
      averageIncomePerOrder: parseFloat(averageIncomePerOrder.toFixed(2)),
      topProducts,
      timeline
    }
  },

  // KHQR Payment Gateway (API KHQR Pro & Bakong dynamic QR)
  async generateKHQR({ amount, currency, amountCurrency, orderId, memo }) {
    try {
      const storeCurrency = this.normalizeCurrency(posState.settings.currency)
      const targetCurrency = this.normalizeCurrency(currency || storeCurrency)
      const sourceCurrency = this.normalizeCurrency(amountCurrency || storeCurrency)
      const rate = parseFloat(posState.settings.exchangeRate) || 4000

      // Convert amount if the caller's amount currency doesn't match the KHQR target currency
      let finalAmount = this.convertCurrency(amount, sourceCurrency, targetCurrency, rate)

      // KHQR formatting rules: KHR must be a whole integer >= 100; USD uses 2 decimal places
      if (targetCurrency === 'KHR') {
        finalAmount = Math.round(finalAmount)
        if (finalAmount < 100) {
          console.warn('KHQR KHR amount must be at least 100 KHR:', finalAmount)
          return null
        }
      } else {
        finalAmount = parseFloat(finalAmount.toFixed(2))
        if (finalAmount <= 0) return null
      }

      const activeBakongAccount = targetCurrency === 'KHR'
        ? (posState.settings.khqrBakongAccountKhr || posState.settings.khqrBakongAccount)
        : posState.settings.khqrBakongAccount

      const res = await api.post('/khqr/generate', {
        amount: finalAmount,
        currency: targetCurrency,
        orderId,
        memo,
        merchantName: posState.settings.khqrMerchantName || posState.settings.storeName,
        bakongAccount: activeBakongAccount,
        merchantCity: posState.settings.khqrMerchantCity || 'Phnom Penh',
        acquiringBank: posState.settings.khqrBank || 'BAKONG'
      })
      return res.data?.data || null
    } catch (err) {
      console.warn('KHQR generation error:', err.message)
      return null
    }
  },
}
