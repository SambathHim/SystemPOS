import express from 'express';
import { facebookCallBack, getFrontendRedirectUrl, googleCallBack, login, logout, refresh, register } from '../controllers/authController.js';
import passport from 'passport';
const authRouter = express.Router();

// Short-lived cache to prevent duplicate browser/proxy hits on the same Facebook OAuth code from causing HTTP 500
const usedFacebookCodes = new Map();
const CODE_CACHE_TTL_MS = 60 * 1000;

function rememberFacebookCode(code, entry) {
    if (!code) return;
    usedFacebookCodes.set(code, { ...entry, expiresAt: Date.now() + CODE_CACHE_TTL_MS });
    if (usedFacebookCodes.size > 200) {
        const now = Date.now();
        for (const [k, v] of usedFacebookCodes.entries()) {
            if (v.expiresAt < now) usedFacebookCodes.delete(k);
        }
    }
}

authRouter.post('/register', register);
authRouter.post('/signup', register);

authRouter.post('/login', login);

authRouter.post('/refresh', refresh);

authRouter.post('/logout', logout);

authRouter.get('/google', passport.authenticate('google', { session: false }));

authRouter.get('/google/callback', (req, res, next) => {
    const frontendTarget = getFrontendRedirectUrl();
    passport.authenticate('google', { session: false }, (err, user) => {
        if (err || !user) {
            console.error('Google OAuth error:', err?.message || 'No user returned');
            return res.redirect(`${frontendTarget}/login?error=AuthenticationFailed`);
        }
        req.user = user;
        return googleCallBack(req, res, next);
    })(req, res, next);
});

authRouter.get('/facebook', passport.authenticate('facebook', { session: false, scope: ['public_profile', 'email'] }));

authRouter.get('/facebook/callback', (req, res, next) => {
    const ua = (req.headers['user-agent'] || '').toLowerCase();
    // Ignore Meta/Facebook link-preview crawlers so they don't consume the one-time OAuth code
    if (ua.includes('facebookexternalhit') || ua.includes('facebot') || ua.includes('meta-externalagent')) {
        return res.status(200).send('OK');
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const frontendTarget = getFrontendRedirectUrl();

    if (req.query.error) {
        console.warn('Facebook OAuth returned error:', req.query.error, req.query.error_description || '');
        return res.redirect(`${frontendTarget}/login?error=AuthenticationFailed`);
    }

    if (code) {
        const cached = usedFacebookCodes.get(code);
        if (cached && cached.expiresAt > Date.now()) {
            console.log('FB CALLBACK DUPLICATE IGNORED:', new Date().toISOString());
            if (cached.redirectUrl) {
                return res.redirect(cached.redirectUrl);
            }
            return res.redirect(`${frontendTarget}/login?error=AuthenticationFailed`);
        }
    }

    passport.authenticate('facebook', { session: false }, (err, user) => {
        if (err) {
            console.error('Facebook OAuth error:', err.message);
            const msg = String(err.message || '').toLowerCase();
            if (msg.includes('authorization code has been used') || msg.includes('code has been used')) {
                rememberFacebookCode(code, { redirectUrl: null });
            }
            return res.redirect(`${frontendTarget}/login?error=AuthenticationFailed`);
        }
        if (!user) {
            return res.redirect(`${frontendTarget}/login?error=AuthenticationFailed`);
        }

        // Capture redirect URL from facebookCallBack so duplicate hits get redirected smoothly
        const origRedirect = res.redirect.bind(res);
        res.redirect = (url) => {
            rememberFacebookCode(code, { redirectUrl: url });
            return origRedirect(url);
        };

        req.user = user;
        return facebookCallBack(req, res, next);
    })(req, res, next);
});

authRouter.get('/me', passport.authenticate('jwt', { session: false }), (req, res) => {
    return res.json({
        success: true,
        user: req.user
    })
})

export default authRouter;