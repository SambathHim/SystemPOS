<script setup>
import { ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import api, { getApiBaseUrl } from '@/utils/api';
import { setTokens } from '@/utils/token';
import { posService } from '@/utils/posStorage';
import ThemeToggle from '@/components/ThemeToggle.vue';
import LanguageToggle from '@/components/LanguageToggle.vue';
import { currentLocale } from '@/utils/i18n';
import loginBg from '@/assets/login-bg.jpg';
import brandLogo from '@/assets/logo.png';

const email = ref('');
const password = ref('');
const errorMessage = ref('');
const isLoading = ref(false);
const router = useRouter();
const route = useRoute();
const API_URL = getApiBaseUrl();

// Catch OAuth failure query params (e.g., /login?error=AuthFailed)
onMounted(() => {
  if (route.query.error) {
    errorMessage.value = 'Social authentication failed. Please try again.';
  }
});

async function handleEmailLogin() {
  errorMessage.value = '';
  isLoading.value = true;

  try {
    const { data } = await api.post(
      '/auth/login',
      {
        email: email.value,
        password: password.value,
      },
      {
        withCredentials: true,
      }
    );

    const token = data.accessToken || data.token;

    if (token) {
      // Store ONLY the short-lived accessToken in memory (refreshToken is in the httpOnly cookie)
      setTokens(token);
      if (data.user) {
        localStorage.setItem('user', JSON.stringify(data.user));
      }
      posService.clearUserState();
      posService.switchToStaff();
      await posService.sync();
      router.push('/dashboard');
    } else {
      errorMessage.value = data.message || 'Login failed. Please check credentials.';
    }
  } catch (err) {
    console.error('Login error:', err);
    if (!err.response) {
      errorMessage.value =
        `Cannot connect to backend server. Please verify the server is running at ${API_URL}.`;
    } else {
      errorMessage.value =
        err.response?.data?.message ||
        err.response?.data?.error ||
        'Invalid email or password.';
    }
  } finally {
    isLoading.value = false;
  }
}

function handleForgotPassword() {
  // TODO: implement forgot password flow
}

function handleFacebookLogin() {
  window.location.href = `${API_URL}/auth/facebook`;
}

function handleSignUp() {
  router.push('/signup');
}
</script>

<template>
  <div class="login-page relative min-h-screen bg-slate-950 flex flex-col justify-center px-6 py-12 lg:px-8 overflow-hidden">
    <!-- Supermarket Background Image + Dark Scrim Overlay -->
    <div
      class="absolute inset-0 bg-cover bg-center scale-105"
      :style="{ backgroundImage: `url(${loginBg})` }"
      aria-hidden="true"
    ></div>
    <div
      class="absolute inset-0 bg-gradient-to-br from-slate-950/85 via-slate-900/75 to-emerald-950/85 backdrop-blur-[2px]"
      aria-hidden="true"
    ></div>

    <div class="absolute top-4 right-4 sm:top-6 sm:right-6 z-20 flex items-center gap-2">
      <LanguageToggle variant="pill" />
    </div>

    <!-- Unified Centered Split Login Container with Border-Only Green Light Beam -->
    <div class="login-glow-wrapper relative z-10 w-full max-w-4xl mx-auto rounded-3xl shadow-2xl shadow-black/70">
      <div class="relative z-10 w-full grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-slate-950/80 backdrop-blur-xl ring-1 ring-white/10">
      <!-- Left Side: Brand Panel -->
      <div class="lg:col-span-5 bg-gradient-to-br from-emerald-950/70 via-slate-900/70 to-slate-950/90 border-b lg:border-b-0 lg:border-r border-white/10 px-8 py-10 sm:p-10 flex flex-col items-center justify-center text-center">
        <div class="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-2xl bg-slate-950/60 p-2.5 shadow-xl shadow-black/40 ring-1 ring-emerald-400/30">
          <img :src="brandLogo" alt="SystemPOS Logo" class="h-full w-full object-contain" />
        </div>
        <h1 class="mt-5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-100">
          SystemPOS
        </h1>
        <p class="mt-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xs hidden sm:block">
          {{ currentLocale === 'km'
            ? 'ប្រព័ន្ធគ្រប់គ្រងការលក់ ស្តុកទំនិញ និងការទូទាត់ប្រាក់ Bakong KHQR ទំនើបសម្រាប់ហាងលក់រាយ។'
            : 'Modern Retail Point of Sale, Inventory Management & Bakong KHQR Checkout.' }}
        </p>

        <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">Bakong KHQR</span>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-slate-300 border border-white/10">USD / KHR</span>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-slate-300 border border-white/10">Barcode POS</span>
        </div>
      </div>

      <!-- Right Side: Login Form Panel -->
      <div class="lg:col-span-7 px-7 py-9 sm:p-10 flex flex-col justify-center">
        <div class="w-full max-w-sm mx-auto">
          <div class="mb-6 text-center lg:text-left">
            <h2 class="text-2xl font-bold tracking-tight text-slate-100">
              {{ currentLocale === 'km' ? 'ចូលទៅកាន់គណនីរបស់អ្នក' : 'Sign in to your account' }}
            </h2>
            <p class="mt-1.5 text-sm text-slate-300">
              {{ currentLocale === 'km' ? 'សូមស្វាគមន៍មកវិញ! សូមបញ្ចូលព័ត៌មានរបស់អ្នក។' : 'Welcome back! Please enter your details.' }}
            </p>
          </div>

        <!-- Registration Success Notification -->
        <div v-if="route.query.registered"
          class="mb-5 flex items-start gap-2.5 rounded-lg bg-green-500/10 p-3.5 text-sm text-green-400 ring-1 ring-inset ring-green-500/20">
          <svg class="h-5 w-5 shrink-0 text-green-400" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd"
              d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
              clip-rule="evenodd" />
          </svg>
          <span>Account created successfully! Please sign in.</span>
        </div>

        <!-- Error Notification -->
        <div v-if="errorMessage"
          class="mb-5 flex items-start gap-2.5 rounded-lg bg-red-500/10 p-3.5 text-sm text-red-400 ring-1 ring-inset ring-red-500/20">
          <svg class="h-5 w-5 shrink-0 text-red-400" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd"
              d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8.28 7.22a.75.75 0 0 0-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 1 0 1.06 1.06L10 11.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L11.06 10l1.72-1.72a.75.75 0 0 0-1.06-1.06L10 8.94 8.28 7.22Z"
              clip-rule="evenodd" />
          </svg>
          <span>{{ errorMessage }}</span>
        </div>

        <!-- Email / Password Form -->
        <form class="space-y-5" @submit.prevent="handleEmailLogin">
          <div>
            <label for="email" class="block text-sm font-medium text-slate-200">{{ currentLocale === 'km' ? 'អាសយដ្ឋានអ៊ីមែល' : 'Email address' }}</label>
            <div class="mt-1.5">
              <input id="email" v-model="email" type="email" name="email" required autocomplete="email"
                placeholder="you@example.com"
                class="login-input block w-full rounded-lg bg-slate-900/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400 ring-1 ring-inset ring-white/15 focus:ring-2 focus:ring-inset focus:ring-emerald-500 outline-none transition" />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between">
              <label for="password" class="block text-sm font-medium text-slate-200">{{ currentLocale === 'km' ? 'ពាក្យសម្ងាត់' : 'Password' }}</label>
              <button type="button" class="text-sm font-medium text-emerald-400 hover:text-emerald-300 transition"
                @click="handleForgotPassword">
                Forgot password?
              </button>
            </div>
            <div class="mt-1.5">
              <input id="password" v-model="password" type="password" name="password" required
                autocomplete="current-password" placeholder="••••••••"
                class="login-input block w-full rounded-lg bg-slate-900/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400 ring-1 ring-inset ring-white/15 focus:ring-2 focus:ring-inset focus:ring-emerald-500 outline-none transition" />
            </div>
          </div>

          <button type="submit" :disabled="isLoading"
            class="login-submit mt-1 flex w-full justify-center items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-950/50 hover:from-emerald-500 hover:to-teal-500 active:from-emerald-700 active:to-teal-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 transition">
            <svg v-if="isLoading" class="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
            </svg>
            <span>{{ isLoading ? (currentLocale === 'km' ? 'កំពុងចូល...' : 'Signing in...') : (currentLocale === 'km' ? 'ចូលប្រើប្រាស់' : 'Sign in') }}</span>
          </button>
        </form>

        <!-- Divider -->
        <div class="relative mt-6">
          <div class="absolute inset-0 flex items-center" aria-hidden="true">
            <div class="w-full border-t border-white/15"></div>
          </div>
          <div class="relative flex justify-center text-sm">
            <span class="bg-slate-950/90 px-3 text-slate-300 rounded-full">Or continue with</span>
          </div>
        </div>

        <!-- OAuth Buttons -->
        <div class="mt-5 grid grid-cols-2 gap-3">
          <!-- Google -->
          <a :href="`${API_URL}/auth/google`"
            class="flex w-full items-center justify-center gap-2.5 rounded-lg bg-slate-900/90 px-4 py-2.5 text-sm font-medium text-slate-100 ring-1 ring-inset ring-white/15 hover:bg-slate-800 active:bg-slate-700 transition">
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
            class="flex w-full items-center justify-center gap-2.5 rounded-lg bg-slate-900/90 px-4 py-2.5 text-sm font-medium text-slate-100 ring-1 ring-inset ring-white/15 hover:bg-slate-800 active:bg-slate-700 transition"
            @click="handleFacebookLogin">
            <svg class="h-4 w-4 shrink-0 fill-[#1877F2]" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
            </svg>
            Facebook
          </button>
        </div>

        <!-- Sign up link -->
        <p class="mt-6 text-center text-sm text-slate-300">
          {{ currentLocale === 'km' ? 'មិនទាន់មានគណនីមែនទេ?' : "Don't have an account?" }}
          <button type="button" class="font-semibold text-emerald-400 hover:text-emerald-300 transition"
            @click="handleSignUp">
            {{ currentLocale === 'km' ? 'ចុះឈ្មោះ' : 'Sign up' }}
          </button>
        </p>

        </div>
      </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@property --border-angle {
  syntax: '<angle>';
  initial-value: 0deg;
  inherits: false;
}

/* Emerald-green light beam masked strictly to the 2px outer border */
.login-glow-wrapper::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 1.5rem;
  padding: 2px;
  background: conic-gradient(
    from var(--border-angle),
    transparent 0deg 280deg,
    rgba(16, 185, 129, 0.35) 305deg,
    #34d399 335deg,
    #10b981 350deg,
    transparent 360deg
  );
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  animation: border-angle-spin 4s linear infinite;
  pointer-events: none;
  z-index: 20;
}

@keyframes border-angle-spin {
  to {
    --border-angle: 360deg;
  }
}

/* Keep the login card & inputs cohesive against the dark supermarket backdrop even in Light Mode */
.login-page :deep(.login-input) {
  background-color: rgba(15, 23, 42, 0.88) !important;
  color: #f1f5f9 !important;
  border-color: rgba(255, 255, 255, 0.15) !important;
}

.login-page :deep(.login-input::placeholder) {
  color: #94a3b8 !important;
}

.login-page :deep(.login-input:focus) {
  border-color: #10b981 !important;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.22) !important;
}

.login-page :deep(.login-submit),
.login-page :deep(.login-submit *) {
  color: #ffffff !important;
}
</style>