import express from 'express';
import { facebookCallBack, googleCallBack, login, logout, refresh, register } from '../controllers/authController.js';
import passport from 'passport';
const authRouter = express.Router();

authRouter.post('/register', register);
authRouter.post('/signup', register);

authRouter.post('/login', login);

authRouter.post('/refresh', refresh);

authRouter.post('/logout', logout);

authRouter.get('/google', passport.authenticate('google', { session: false }));

authRouter.get('/google/callback', passport.authenticate('google', { session: false, failureRedirect: '/login' }), googleCallBack);

authRouter.get('/facebook', passport.authenticate('facebook', { session: false, scope: ['email'] }));

authRouter.get('/facebook/callback', (req, res, next) => {
    console.log('FB CALLBACK HIT:', new Date().toISOString(), 'code:', req.query.code?.slice(0, 10), 'ua:', req.headers['user-agent']);
    next();
}, passport.authenticate('facebook', { session: false, failureRedirect: '/login' }), facebookCallBack);

authRouter.get('/facebook/callback', (req, res, next) => {
    const ua = (req.headers['user-agent'] || '').toLowerCase();
    if (ua.includes('facebookexternalhit') || ua.includes('facebot') || ua.includes('meta-externalagent')) {
        return res.status(200).send('OK');
    }
    next();
}, passport.authenticate('facebook', { session: false, failureRedirect: '/login' }), facebookCallBack);

authRouter.get('/me', passport.authenticate('jwt', { session: false }), (req, res) => {
    return res.json({
        success: true,
        user: req.user
    })
})

export default authRouter;