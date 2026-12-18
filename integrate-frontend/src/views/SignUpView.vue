<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import api, { getApiBaseUrl } from '@/utils/api'
import { setTokens } from '@/utils/token'
import { posService } from '@/utils/posStorage'
import ThemeToggle from '@/components/ThemeToggle.vue'
import LanguageToggle from '@/components/LanguageToggle.vue'
import { currentLocale } from '@/utils/i18n'

const router = useRouter()
const API_URL = getApiBaseUrl()

const name = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const ownerPin = ref('')
const showOwnerPin = ref(false)
const errorMessage = ref('')
const isLoading = ref(false)

async function handleEmailSignUp() {
  errorMessage.value = ''

  if (password.value !== confirmPassword.value) {
    errorMessage.value = currentLocale.value === 'km' ? 'ពាក្យសម្ងាត់មិនត្រូវគ្នាទេ។' : 'Passwords do not match.'
    return
  }

  if (password.value.length < 6) {
    errorMessage.value = currentLocale.value === 'km' ? 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងហោចណាស់ ៦ តួអក្សរ។' : 'Password must be at least 6 characters.'
    return
  }

  const cleanPin = String(ownerPin.value || '').trim()
  if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 6 || !/^\d+$/.test(cleanPin)) {
    errorMessage.value = currentLocale.value === 'km' 
      ? 'សូមបង្កើតលេខកូដសម្ងាត់ (PIN) ៤ ទៅ ៦ ខ្ទង់ជាលេខសុទ្ធ (ដាច់ដោយឡែកពីពាក្យសម្ងាត់)។' 
      : 'Please create a 4 to 6 digit Security PIN (numbers only, separate from your password).'
    return
  }

  isLoading.value = true

  try {
    let response
    try {
      response = await api.post(
        '/auth/register',
        {
          name: name.value,
          email: email.value,
          password: password.value,
          ownerPin: cleanPin,
          merchantPin: cleanPin
        },
        {
          withCredentials: true,
        }
      )
    } catch (endpointErr) {
      if (endpointErr.response?.status === 404) {
        response = await api.post(
          '/auth/signup',
          {
            name: name.value,
            email: email.value,
            password: password.value,
            ownerPin: cleanPin,
            merchantPin: cleanPin
          },
          {
            withCredentials: true,
          }
        )
      } else {
        throw endpointErr
      }
    }

    const data = response.data
    console.log('Registration success:', data)

    // If backend returns an auth token, log the user in directly
    if (data.token || data.accessToken) {
      const accessToken = data.token || data.accessToken
      const refreshToken = data.refreshToken || data.user?.refreshToken || ''
      setTokens(accessToken, refreshToken)
      if (data.user) {
        localStorage.setItem('user', JSON.stringify(data.user))
      }
      posService.clearUserState()
      posService.switchToStaff()
      await posService.sync()
      router.push('/dashboard')
    } else {
      router.push({ path: '/', query: { registered: 'true' } })
    }
  } catch (err) {
    console.error('Registration error:', err)
    errorMessage.value =
      err.response?.data?.message ||
      err.response?.data?.error ||
      'Failed to create account. Please try again.'
  } finally {
    isLoading.value = false
  }
}

function handleFacebookLogin() {
  window.location.href = `${API_URL}/auth/facebook`
}

function handleSignIn() {
  router.push('/')
}
</script>

<template>
  <div class="min-h-screen bg-gray-800 flex flex-col justify-center px-6 py-12 lg:px-8 relative">
    <div class="absolute top-4 right-4 sm:top-6 sm:right-6 z-10 flex items-center gap-2">
      <LanguageToggle variant="pill" />
      <ThemeToggle variant="icon" />
    </div>
    <div class="sm:mx-auto sm:w-full sm:max-w-sm">
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 shadow-lg shadow-emerald-600/25">
        <svg class="h-7 w-7 text-white" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round"
            d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0ZM3 19.235v-.11a6.375 6.375 0 0 1 12.75 0v.109A12.318 12.318 0 0 1 9.374 21c-2.331 0-4.512-.645-6.374-1.765Z" />
        </svg>
      </div>
      <h2 class="mt-6 text-center text-2xl font-bold tracking-tight text-white">
        {{ currentLocale === 'km' ? 'បង្កើតគណនីថ្មី' : 'Create an account' }}
      </h2>
      <p class="mt-2 text-center text-sm text-gray-400">
        {{ currentLocale === 'km' ? 'ចាប់ផ្តើមដំណើរការជាមួយយើងថ្ងៃនេះ។ សូមបំពេញព័ត៌មានរបស់អ្នកខាងក្រោម។' : 'Start your journey today. Fill in your details below.' }}
      </p>
    </div>

    <div class="mt-8 sm:mx-auto sm:w-full sm:max-w-sm">
      <div class="bg-gray-900 px-6 py-8 rounded-2xl shadow-xl ring-1 ring-white/10">

        <div v-if="errorMessage"
          class="mb-5 flex items-start gap-2.5 rounded-lg bg-red-500/10 p-3.5 text-sm text-red-400 ring-1 ring-inset ring-red-500/20">
          <svg class="h-5 w-5 shrink-0 text-red-400" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd"
              d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8.28 7.22a.75.75 0 0 0-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 1 0 1.06 1.06L10 11.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L11.06 10l1.72-1.72a.75.75 0 0 0-1.06-1.06L10 8.94 8.28 7.22Z"
              clip-rule="evenodd" />
          </svg>
          <span>{{ errorMessage }}</span>
        </div>

        <form class="space-y-4" @submit.prevent="handleEmailSignUp">
          <div>
            <label for="name" class="block text-sm font-medium text-gray-300">{{ currentLocale === 'km' ? 'ឈ្មោះពេញ' : 'Full name' }}</label>
            <div class="mt-1.5">
              <input id="name" v-model="name" type="text" name="name" required autocomplete="name"
                placeholder="John Doe"
                class="block w-full rounded-lg bg-gray-800 px-3.5 py-2.5 text-sm text-white placeholder:text-gray-500 ring-1 ring-inset ring-white/10 focus:ring-2 focus:ring-inset focus:ring-emerald-500 outline-none transition" />
            </div>
          </div>

          <div>
            <label for="email" class="block text-sm font-medium text-gray-300">{{ currentLocale === 'km' ? 'អាសយដ្ឋានអ៊ីមែល' : 'Email address' }}</label>
            <div class="mt-1.5">
              <input id="email" v-model="email" type="email" name="email" required autocomplete="email"
                placeholder="you@example.com"
                class="block w-full rounded-lg bg-gray-800 px-3.5 py-2.5 text-sm text-white placeholder:text-gray-500 ring-1 ring-inset ring-white/10 focus:ring-2 focus:ring-inset focus:ring-emerald-500 outline-none transition" />
            </div>
          </div>

          <div>
            <label for="password" class="block text-sm font-medium text-gray-300">{{ currentLocale === 'km' ? 'ពាក្យសម្ងាត់' : 'Password' }}</label>
            <div class="mt-1.5">
              <input id="password" v-model="password" type="password" name="password" required
                autocomplete="new-password" placeholder="••••••••"
                class="block w-full rounded-lg bg-gray-800 px-3.5 py-2.5 text-sm text-white placeholder:text-gray-500 ring-1 ring-inset ring-white/10 focus:ring-2 focus:ring-inset focus:ring-emerald-500 outline-none transition" />
            </div>
          </div>

          <div>
            <label for="confirmPassword" class="block text-sm font-medium text-gray-300">{{ currentLocale === 'km' ? 'បញ្ជាក់ពាក្យសម្ងាត់' : 'Confirm password' }}</label>
            <div class="mt-1.5">
              <input id="confirmPassword" v-model="confirmPassword" type="password" name="confirmPassword" required
                autocomplete="new-password" placeholder="••••••••"
                class="block w-full rounded-lg bg-gray-800 px-3.5 py-2.5 text-sm text-white placeholder:text-gray-500 ring-1 ring-inset ring-white/10 focus:ring-2 focus:ring-inset focus:ring-emerald-500 outline-none transition" />
            </div>
          </div>

          <!-- Dedicated Owner Security PIN (Created separately from password) -->
          <div class="rounded-xl bg-gray-800/80 p-3.5 border border-white/10 space-y-2">
            <div class="flex items-center justify-between">
              <label for="ownerPin" class="block text-sm font-semibold text-white">
                {{ currentLocale === 'km' ? 'បង្កើតលេខកូដសម្ងាត់ PIN ម្ចាស់ហាង' : 'Create Owner Security PIN' }}
              </label>
              <span class="text-[11px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full font-bold">
                {{ currentLocale === 'km' ? 'ដាច់ដោយឡែកពីពាក្យសម្ងាត់' : 'Separate from password' }}
              </span>
            </div>
            
            <div class="relative">
              <input id="ownerPin" v-model="ownerPin" :type="showOwnerPin ? 'text' : 'password'" maxlength="6" inputmode="numeric"
                required placeholder="••••"
                class="block w-full rounded-lg bg-gray-900 px-3.5 py-2.5 text-sm text-white placeholder:text-gray-500 font-mono tracking-widest ring-1 ring-inset ring-white/10 focus:ring-2 focus:ring-inset focus:ring-emerald-500 outline-none transition pr-14" />
              <button type="button" @click="showOwnerPin = !showOwnerPin"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white text-xs font-semibold px-1 py-0.5">
                {{ showOwnerPin ? 'Hide' : 'Show' }}
              </button>
            </div>

            <p class="text-[11px] text-gray-400 leading-relaxed">
              {{ currentLocale === 'km' 
                ? 'លេខកូដ ៤ ទៅ ៦ ខ្ទង់នេះប្រើដើម្បីប្តូរពីបុគ្គលិកគិតលុយទៅសិទ្ធិម្ចាស់ហាង និងមើលរបាយការណ៍ចំណូលនៅលើម៉ាស៊ីន POS។' 
                : 'Use this 4-6 digit numeric code on the POS register to unlock Owner mode, view income, and manage store settings.' }}
            </p>
          </div>

          <button type="submit" :disabled="isLoading"
            class="mt-2 flex w-full items-center justify-center rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 transition shadow-emerald-600/25">
            <svg v-if="isLoading" class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z">
              </path>
            </svg>
            {{ isLoading ? (currentLocale === 'km' ? 'កំពុងបង្កើតគណនី...' : 'Creating account...') : (currentLocale === 'km' ? 'បង្កើតគណនី' : 'Create account') }}
          </button>
        </form>

        <div class="relative mt-6">
          <div class="absolute inset-0 flex items-center" aria-hidden="true">
            <div class="w-full border-t border-white/10"></div>
          </div>
          <div class="relative flex justify-center text-sm">
            <span class="bg-gray-900 px-3 text-gray-400">Or continue with</span>
          </div>
        </div>

        <div class="mt-5 grid grid-cols-2 gap-3">
          <a :href="`${API_URL}/auth/google`"
            class="flex w-full items-center justify-center gap-2.5 rounded-lg bg-gray-800 px-4 py-2.5 text-sm font-medium text-gray-200 ring-1 ring-inset ring-white/10 hover:bg-gray-700 active:bg-gray-600 transition">
            <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4" />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853" />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                fill="#FBBC05" />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335" />
            </svg>
            Google
          </a>

          <!-- Facebook -->
          <button type="button"
            class="flex w-full items-center justify-center gap-2.5 rounded-lg bg-gray-800 px-4 py-2.5 text-sm font-medium text-gray-200 ring-1 ring-inset ring-white/10 hover:bg-gray-700 active:bg-gray-600 transition"
            @click="handleFacebookLogin">
            <svg class="h-4 w-4 shrink-0 fill-[#1877F2]" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
            </svg>
            Facebook
          </button>
        </div>

        <p class="mt-6 text-center text-sm text-gray-400">
          {{ currentLocale === 'km' ? 'មានគណនីរួចហើយមែនទេ?' : 'Already have an account?' }}
          <button type="button" class="font-semibold text-emerald-400 hover:text-emerald-300 transition"
            @click="handleSignIn">
            {{ currentLocale === 'km' ? 'ចូលប្រើប្រាស់' : 'Sign in' }}
          </button>
        </p>

      </div>
    </div>
  </div>
</template>
