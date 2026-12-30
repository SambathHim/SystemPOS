import axios from "axios";
import { clearToken, getAccessToken, setTokens } from "./token";

/**
 * Resolves the backend API base URL dynamically.
 * Priority:
 *  1. VITE_BACKEND_URL in .env (e.g. https://api.yourdomain.com/api or /api)
 *  2. VITE_DOMAIN_NAME in .env (e.g. yourdomain.com -> https://yourdomain.com/api)
 *  3. In-browser detection (when hosted on a custom domain with reverse proxy like Nginx)
 *  4. Default to http://localhost:3000/api for local development
 */
export function getApiBaseUrl() {
    const isLiveBrowserHost =
        typeof window !== 'undefined' &&
        window.location?.hostname &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1' &&
        !window.location.hostname.endsWith('.local');

    const envUrl = import.meta.env.VITE_BACKEND_URL;
    if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
        const trimmed = envUrl.trim().replace(/\/+$/, '');
        const isLocalEnvUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed);
        // Never use a baked-in localhost API URL when running on a deployed domain (e.g. Vercel)
        if (!(isLiveBrowserHost && isLocalEnvUrl)) {
            return trimmed.replace(/(\/api)+$/i, '/api');
        }
    }

    const domainName = import.meta.env.VITE_DOMAIN_NAME;
    if (domainName && typeof domainName === 'string' && domainName.trim()) {
        const cleanDomain = domainName.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        return `https://${cleanDomain}/api`;
    }

    // Dynamic browser origin fallback when running on a live domain
    if (isLiveBrowserHost) {
        return `${window.location.origin}/api`;
    }

    return 'http://localhost:3000/api';
}

/**
 * Resolves the backend root URL (without /api suffix) for static uploads/assets.
 */
export function getBackendBaseUrl() {
    return getApiBaseUrl().replace(/\/api\/?$/, '');
}

const api = axios.create({
    baseURL: getApiBaseUrl()
});

api.interceptors.request.use((config) => {
    const token = getAccessToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
    failedQueue.forEach(prom => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};

api.interceptors.response.use(
    response => response, 
    async error => {
        const originalRequest = error.config;

        if (error.response?.status === 401 && !originalRequest._retry) {
            
            if (isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                }).then(token => {
                    originalRequest.headers.Authorization = `Bearer ${token}`;
                    return api(originalRequest);
                }).catch(err => Promise.reject(err));
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                const { data } = await axios.post(
                    `${getApiBaseUrl()}/auth/refresh`,
                    {},
                    { withCredentials: true }
                );
                
                const newAccess = data.accessToken;

                setTokens(newAccess);

                originalRequest.headers.Authorization = `Bearer ${newAccess}`;
                
                processQueue(null, newAccess);
                
                return api(originalRequest);

            } catch (err) {
                console.error("Refresh token expired or invalid:", err);
                processQueue(err, null);
                clearToken();
                
                window.location.href = '/'; 
                
                return Promise.reject(err);
            } finally {
                isRefreshing = false;
            }
        }
        return Promise.reject(error);
    }
);

export default api;
