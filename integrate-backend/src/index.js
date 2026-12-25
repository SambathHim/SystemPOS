import 'dotenv/config';
import express from 'express';
import path from 'path';
import router from './routes/index.js';
import connectDB, { ensureConnected } from './config/database.js';
import cookieParser from 'cookie-parser';
import passport from 'passport';
import cors from 'cors';
import { facebookStrategy, githubStrategy, googleStrategy, jwtAuthenticate } from './middlewares/index.js';
import { securityHeaders, createRateLimiter, sanitizeNoSql } from './middlewares/security.js';

const app = express();

// Security: Disable express fingerprint header & trust proxy for accurate IP / HTTPS detection
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security: Apply modern HTTP security headers
app.use(securityHeaders);

// 1. Configure dynamic CORS origins (supports localhost, custom DOMAIN_NAME, FRONTEND_URL, and ALLOWED_ORIGINS)
const cleanDomain = (process.env.DOMAIN_NAME || '')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .toLowerCase();

const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);

const baseAllowedOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    process.env.FRONTEND_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}` : null,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}` : null,
    ...configuredOrigins
].filter(Boolean);

function isOriginAllowed(origin) {
    if (!origin) return true; // Mobile apps, curl, server-to-server, or same-origin
    if (baseAllowedOrigins.includes(origin)) return true;

    // Allow localhost/127.0.0.1 on any port in development
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return true;
    }

    // Check if origin matches configured DOMAIN_NAME (apex or any subdomain, e.g. pos.yourdomain.com)
    if (cleanDomain) {
        try {
            const parsed = new URL(origin);
            const host = parsed.hostname.toLowerCase();
            if (host === cleanDomain || host.endsWith(`.${cleanDomain}`)) {
                return true;
            }
        } catch {
            return false;
        }
    }

    return false;
}

app.use(cors({
    origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
            callback(null, true);
        } else {
            console.warn(`[CORS Blocked] Origin: ${origin}`);
            callback(new Error(`CORS Policy: Origin ${origin} not allowed`));
        }
    },
    credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Security: Sanitize incoming request bodies and queries against NoSQL injection
app.use(sanitizeNoSql);

app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

passport.use(googleStrategy);
passport.use(githubStrategy);
passport.use(facebookStrategy);
passport.use(jwtAuthenticate);

// Security: Rate limiting to protect against brute-force and DDoS
const apiRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 300,
    message: 'Too many requests. Please wait a moment.'
});

const authRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 15,
    message: 'Too many authentication attempts. Please try again in a minute.'
});

const paymentRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 40,
    message: 'Too many payment requests. Please wait a moment.'
});

// Apply rate limits
app.use('/api', apiRateLimiter);
app.use('/api/auth/login', authRateLimiter);
app.use('/api/auth/register', authRateLimiter);
app.use('/api/auth/signup', authRateLimiter);
app.use('/api/khqr/generate', paymentRateLimiter);
app.use('/api/khqr/check', paymentRateLimiter);

app.use('/api', async (req, res, next) => {
    try {
        await ensureConnected();
        next();
    } catch (err) {
        console.warn('DB connection check failed:', err.message);
        res.status(503).json({
            success: false,
            message: 'Database connection currently unavailable'
        });
    }
});

app.use('/api', router);

app.use((err, req, res, next) => {
    console.error('Unhandled server error:', err);
    res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Internal Server Error'
    });
});

const PORT = process.env.PORT || 3000;

console.log('🔄 Initializing MongoDB connection...');
await connectDB();

app.listen(PORT, () => {
    console.log(`🚀 SystemPOS Backend running on port ${PORT}`);
    console.log(`📁 Static files served at http://localhost:${PORT}/uploads`);
    console.log(`🔗 API Base URL: http://localhost:${PORT}/api`);
    if (cleanDomain) {
        console.log(`🌐 Production Domain: https://${cleanDomain}`);
    }
});