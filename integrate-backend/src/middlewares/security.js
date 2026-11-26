export function securityHeaders(req, res, next) {
    // Prevent browser MIME-sniffing
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Prevent framing / clickjacking attacks
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');

    // Modern browsers disable deprecated XSS auditor which had vulnerabilities
    res.setHeader('X-XSS-Protection', '0');

    // Control referrer data leakage
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    // Isolate browsing context from cross-origin popups
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

    // Enforce HTTPS HSTS when in production or on HTTPS
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps || process.env.NODE_ENV === 'production' || process.env.DOMAIN_NAME) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    next();
}

/**
 * 2. In-Memory Rate Limiter
 * Tracks requests per IP address using a sliding time window.
 * Automatically cleans up expired buckets to ensure zero memory leaks.
 */
export function createRateLimiter({
    windowMs = 60 * 1000, 
    max = 60,             
    message = 'Too many requests from this IP, please try again later.'
} = {}) {
    const hits = new Map();

    // Periodic garbage collection every 60 seconds
    setInterval(() => {
        const now = Date.now();
        for (const [ip, record] of hits.entries()) {
            if (now > record.resetTime) {
                hits.delete(ip);
            }
        }
    }, 60 * 1000).unref();

    return (req, res, next) => {
        // Resolve client IP, honoring trust proxy if enabled
        const clientIp = req.ip ||
            req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
            req.socket?.remoteAddress ||
            'unknown-ip';

        const now = Date.now();
        let record = hits.get(clientIp);

        if (!record || now > record.resetTime) {
            record = {
                count: 1,
                resetTime: now + windowMs
            };
            hits.set(clientIp, record);
        } else {
            record.count += 1;
        }

        const remaining = Math.max(0, max - record.count);
        const retryAfterSec = Math.ceil((record.resetTime - now) / 1000);

        res.setHeader('RateLimit-Limit', max);
        res.setHeader('RateLimit-Remaining', remaining);
        res.setHeader('RateLimit-Reset', retryAfterSec);

        if (record.count > max) {
            res.setHeader('Retry-After', retryAfterSec);
            return res.status(429).json({
                success: false,
                message,
                retryAfter: retryAfterSec
            });
        }

        next();
    };
}

/**
 * 3. NoSQL Injection Sanitizer
 * Recursively strips keys starting with '$' or containing '.' from inputs
 * in-place to protect Mongoose and MongoDB against operator injection (e.g. { "$ne": null })
 * without reassigning getter-only properties (like req.query in Express 5).
 */
function sanitizeInPlace(obj) {
    if (!obj || typeof obj !== 'object') return;

    if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) {
            if (obj[i] && typeof obj[i] === 'object') {
                sanitizeInPlace(obj[i]);
            }
        }
        return;
    }

    for (const key of Object.keys(obj)) {
        if (key.startsWith('$') || key.includes('.')) {
            delete obj[key];
        } else if (obj[key] && typeof obj[key] === 'object') {
            sanitizeInPlace(obj[key]);
        }
    }
}

export function sanitizeNoSql(req, res, next) {
    try {
        if (req.body && typeof req.body === 'object') {
            sanitizeInPlace(req.body);
        }
        if (req.query && typeof req.query === 'object') {
            sanitizeInPlace(req.query);
        }
        if (req.params && typeof req.params === 'object') {
            sanitizeInPlace(req.params);
        }
    } catch {
        // Non-blocking safety fallback
    }
    next();
}
