const SECRET_STORAGE_KEY = '__spos_sec_v1__'
let _inMemoryAccessToken = null

function getSecretEntropy() {
  if (typeof window === 'undefined') return 'pos_sec_entropy'
  const origin = window.location.origin || 'system_pos'
  const screen = `${window.screen?.width || 1920}x${window.screen?.height || 1080}`
  return `SPOS_K_${origin.split('').reverse().join('')}_${screen}`
}

function encryptToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return ''
  try {
    const salt = getSecretEntropy()
    let cipher = ''
    for (let i = 0; i < rawToken.length; i++) {
      cipher += String.fromCharCode(rawToken.charCodeAt(i) ^ salt.charCodeAt(i % salt.length))
    }
    return btoa(encodeURIComponent(cipher))
  } catch {
    return ''
  }
}

function decryptToken(cipherBase64) {
  if (!cipherBase64 || typeof cipherBase64 !== 'string') return null
  try {
    const salt = getSecretEntropy()
    const cipher = decodeURIComponent(atob(cipherBase64))
    let token = ''
    for (let i = 0; i < cipher.length; i++) {
      token += String.fromCharCode(cipher.charCodeAt(i) ^ salt.charCodeAt(i % salt.length))
    }
    if (token.includes('.') && token.split('.').length === 3) {
      return token
    }
    return null
  } catch {
    return null
  }
}

export const getAccessToken = () => {
  if (_inMemoryAccessToken) {
    return _inMemoryAccessToken
  }

  if (typeof window !== 'undefined') {
    // Check obfuscated storage
    const encrypted = sessionStorage.getItem(SECRET_STORAGE_KEY) || localStorage.getItem(SECRET_STORAGE_KEY)
    if (encrypted) {
      const decrypted = decryptToken(encrypted)
      if (decrypted) {
        _inMemoryAccessToken = decrypted
        return decrypted
      }
    }
    const legacyToken = localStorage.getItem('accessToken') || localStorage.getItem('token')
    if (legacyToken) {
      setTokens(legacyToken)
      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('token')
      return legacyToken
    }
  }
  return null
}


export const setTokens = (access, _refresh = null) => {
  _inMemoryAccessToken = access || null

  if (typeof window !== 'undefined') {
    if (access) {
      const encrypted = encryptToken(access)
      sessionStorage.setItem(SECRET_STORAGE_KEY, encrypted)
      localStorage.setItem(SECRET_STORAGE_KEY, encrypted)
    } else {
      sessionStorage.removeItem(SECRET_STORAGE_KEY)
      localStorage.removeItem(SECRET_STORAGE_KEY)
    }

    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    localStorage.removeItem('token')
  }
}

export const clearToken = () => {
  _inMemoryAccessToken = null

  if (typeof window !== 'undefined') {
    sessionStorage.removeItem(SECRET_STORAGE_KEY)
    localStorage.removeItem(SECRET_STORAGE_KEY)
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    localStorage.removeItem('token')
  }
}

export const getRefreshToken = () => {
  return null
}

if (typeof window !== 'undefined') {
  window.__getDebugToken = () => {
    const token = getAccessToken()
    if (!token) {
      console.warn('⚠️ No active token found. You are currently logged out.')
      return null
    }
    try {
      const parts = token.split('.')
      const payload = JSON.parse(decodeURIComponent(escape(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))))
      const info = {
        rawToken: token,
        payload,
        expiresAt: new Date(payload.exp * 1000).toLocaleString()
      }
      console.log('🔑 Active JWT Token & Decoded Payload:', info)
      return info
    } catch {
      console.log('🔑 Active JWT Token:', token)
      return token
    }
  }
}