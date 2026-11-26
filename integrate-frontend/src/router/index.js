import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import DashboardView from '@/views/DashboardView.vue'
import Process from '@/views/Process.vue'
import SignUpView from '@/views/SignUpView.vue'
import { getAccessToken } from '@/utils/token'
import { posService } from '@/utils/posStorage'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/signup',
      name: 'signup',
      component: SignUpView,
    },
    {
      path: '/register',
      redirect: '/signup',
    },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: DashboardView,
      meta: { requiresAuth: true }, // Protects /dashboard and all its children automatically!
      children: [
        {
          path: '',
          name: 'pos-register',
          component: () => import('@/views/pos/PosRegisterView.vue'),
        },
        {
          path: 'products',
          name: 'pos-products',
          component: () => import('@/views/pos/PosProductsView.vue'),
        },
        {
          path: 'orders',
          name: 'pos-orders',
          component: () => import('@/views/pos/PosOrdersView.vue'),
        },
        {
          path: 'settings',
          name: 'pos-settings',
          component: () => import('@/views/pos/PosSettingsView.vue'),
          meta: { merchantOnly: true },
        },
        {
          path: 'income',
          name: 'pos-income',
          component: () => import('@/views/pos/PosIncomeView.vue'),
          meta: { merchantOnly: true },
        }
      ]
    },
    {
      path: '/login',
      name: 'login',
      component: Process
    },
    {
      path: '/auth-success',
      redirect: to => ({ path: '/login', query: to.query })
    },
  ],
  strict: true,
})

router.beforeEach((to, from) => {
  // Checks if this route or any of its parent routes has requiresAuth: true
  const requiresAuth = to.matched.some(record => record.meta.requiresAuth);
  const isAuthenticated = Boolean(getAccessToken());

  // 1. Not logged in -> kick back to home/login
  if (requiresAuth && !isAuthenticated) {
    return '/';
  }

  // 2. Staff role protection -> prevent accessing merchant-only components (Income and Settings)
  const isMerchantOnly = to.matched.some(record => record.meta.merchantOnly);
  if (isMerchantOnly && posService.isStaff()) {
    return '/dashboard?restricted=merchant';
  }
});

export default router