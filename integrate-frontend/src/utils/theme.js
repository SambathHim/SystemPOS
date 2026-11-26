import { ref, computed } from 'vue'

const THEME_KEY = 'spos_theme'

function getInitialTheme() {
  if (typeof window === 'undefined') return 'dark'
  const saved = localStorage.getItem(THEME_KEY)
  if (saved === 'light' || saved === 'dark') {
    return saved
  }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

export const currentTheme = ref(getInitialTheme())

export const isDark = computed(() => currentTheme.value === 'dark')

export function applyTheme(theme) {
  currentTheme.value = theme
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch (e) {
    // Ignore storage quota errors
  }

  if (typeof document !== 'undefined') {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
      root.classList.remove('light')
    } else {
      root.classList.remove('dark')
      root.classList.add('light')
    }
  }
}

export function setTheme(theme) {
  applyTheme(theme === 'light' ? 'light' : 'dark')
}

export function toggleTheme() {
  const next = currentTheme.value === 'dark' ? 'light' : 'dark'
  applyTheme(next)
  return next
}

// Auto-apply on module load
if (typeof window !== 'undefined') {
  applyTheme(currentTheme.value)
}
