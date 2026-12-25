import { validationResult, body, query } from 'express-validator'
import UserModel from '../models/userModel.js';
import { ensureConnected } from '../config/database.js';
import jwt from 'jsonwebtoken'
import asyncHandler from 'express-async-handler'

import { Strategy, ExtractJwt } from 'passport-jwt'
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as FacebookStrategy } from 'passport-facebook';

export const validateResult = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        const formattedErrors = errors.array().map(err => ({
            field: err.path,
            message: err.msg
        }));

        return res.status(400).json({
            success: false,
            errors: formattedErrors
        });
    }

    next();
};
export const createUserValidator = [
    body('firstName')
        .trim()
        .notEmpty()
        .withMessage('firstName is required')
        .isAlpha('en-US')
        .withMessage('Only English alphanets allowed')
    ,
    body('lastName')
        .trim()
        .notEmpty()
        .withMessage('lastName is required')
        .isAlpha('en-US')
        .withMessage('Only English alphanets allowed'),
    body('age')
        .isInt({ min: 18, max: 100 })
        .withMessage('Age must be between 18 and 100'),
    body('username')
        .trim()
        .notEmpty()
        .withMessage('username is required')
        .toLowerCase(),
    body('dateOfBirth')
        .isISO8601()
        .toDate()
        .withMessage('Invalid date format')
        .custom((date) => {
            const age = Math.floor((new Date() - date) / 31557600000);
            if (age < 18) {
                throw new Error('Must be at least 18 years old');
            }
            return true;
        }),
    body('email')
        .trim()
        .normalizeEmail()
        .isEmail()
        .withMessage("Please provided valid email address!")
        .custom(async (email) => {
            const user = await UserModel.findOne({ email });
            if (user) {
                throw new Error('Email already exists');
            }
        }),
    body('profile')
        .trim()
        .isMongoId()
        .withMessage("File must be mongoID"),
    body('password')
        .trim()
        .notEmpty()
        .withMessage('password is required')
        .isLength({ min: 8 })
        .withMessage('Minimum 8 characters')
    ,
    validateResult
]

export const createPostValidator = [
    body('text')
        .trim()
        .notEmpty()
        .withMessage('Name is required')
        .isString(),
    body('title')
        .trim()
        .notEmpty()
        .withMessage('Title is required')
        .isLength({ min: 12 })
        .withMessage("title chareacters count must be 12 minimum!"),
    body('author')
        .trim()
        .notEmpty()
        .withMessage('Author is required')
        .isMongoId()
        .withMessage("Author must be a valid Mongodb ID"),
    validateResult
]

export const getPostValidation = [
    query('page')
        .optional()
        .isInt({ min: 1 })
        .toInt(),

    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .toInt(),
    validateResult
]

export const authorize = (...roles) => {
    return (req, res, next) => {
        console.log(req.user)
        if (!roles.includes(req.user.role)) {
            throw Error(`Role '${req.user.role}' is not authorized to access this route`)
        }
        next();
    };
}

export const checkOwnership = (Model) =>
    asyncHandler(async (req, res, next) => {
        const resource = await Model.findById(req.params.id);
        if (!resource) throw Error('Resource not found')
        // console.log(resource.author.toString())
        // console.log(req.user)

        const isOwner = resource.author.toString() === req.user.sub.toString();
        const isAdmin = req.user.role === 'admin';

        if (!(isOwner || isAdmin)) {
            throw Error('You do not have permission to modify this resource')
        }

        req.resource = resource; // Attach so controller doesn't re-fetch
        next();
    });


export const verifyJWT = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({
            success: false,
            message: "Authentication required"
        });
    }
    const token = authHeader.split(' ')[1];
    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Token missing"
        });
    }
    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        req.user = payload;
        req.userId = payload.sub || payload._id || payload.id;
        next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }
};

export const optionalAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader) {
        const token = authHeader.split(' ')[1];
        if (token) {
            try {
                const payload = jwt.verify(token, process.env.JWT_SECRET);
                req.user = payload;
                req.userId = payload.sub || payload._id || payload.id;
            } catch (err) {
                // Ignore token errors for optional auth
            }
        }
    }
    next();
};


export const jwtAuthenticate = new Strategy({
    secretOrKey: process.env.JWT_SECRET,
    jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
    issuer: 'TFDServer'
}, (payload, done) => {
    done(null, payload)
})

const isDeployedEnv = () => {
    return Boolean(process.env.DOMAIN_NAME || process.env.VERCEL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL);
};

const resolveBackendUrl = () => {
    if (process.env.BACKEND_URL && !(isDeployedEnv() && process.env.BACKEND_URL.includes('localhost'))) {
        return process.env.BACKEND_URL.replace(/\/api\/?$/, '');
    }
    if (process.env.DOMAIN_NAME) {
        const domain = process.env.DOMAIN_NAME.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        return `https://${domain}`;
    }
    if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
        const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        return `https://${domain}`;
    }
    if (process.env.VERCEL_URL) {
        const domain = process.env.VERCEL_URL.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        return `https://${domain}`;
    }
    return `http://localhost:${process.env.PORT || 3000}`;
};

const resolveCallbackUrl = (configuredUrl, routePath) => {
    if (configuredUrl && !(isDeployedEnv() && configuredUrl.includes('localhost'))) {
        return configuredUrl;
    }
    return `${resolveBackendUrl()}${routePath}`;
};

export const googleStrategy = new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: resolveCallbackUrl(process.env.GOOGLE_CALLBACK_URL, '/api/auth/google/callback'),
    proxy: true,
    scope: ['profile', 'email'],
}, async (accessToken, refreshToken, profile, done) => {
    try {
        await ensureConnected();
        // 1. Try to find by googleId
        let user = await UserModel.findOne({ googleId: profile.id });
        if (user) return done(null, user);

        // 2. Try to link to an existing account with the same email
        const email = profile.emails?.[0]?.value;
        if (email) {
            user = await UserModel.findOne({ email });
            if (user) {
                user.googleId = profile.id;
                if (!user.avatar) user.avatar = profile.photos?.[0]?.value;
                await user.save({ validateBeforeSave: false });
                return done(null, user);
            }
        }

        const displayName = profile.displayName || profile.name?.givenName || 'Google User';
        const nameParts = displayName.trim().split(/\s+/);
        const firstName = nameParts[0] || 'User';
        const lastName = nameParts.slice(1).join(' ') || '';

        // 3. Create a new user
        user = await UserModel.create({
            googleId: profile.id,
            firstName,
            lastName,
            username: profile.displayName || (email ? email.split('@')[0] : displayName),
            email,
            avatar: profile.photos?.[0]?.value,
        });

        done(null, user);
    } catch (err) {
        done(err, null);
    }
})

export const githubStrategy = new GitHubStrategy(
    {
        clientID: process.env.GITHUB_CLIENT_ID || 'dummy_gh_id',
        clientSecret: process.env.GITHUB_CLIENT_SECRET || 'dummy_gh_secret',
        callbackURL: resolveCallbackUrl(process.env.GITHUB_CALLBACK_URL, '/api/auth/github/callback'),
        proxy: true,
        scope: ['user:email'],
    },
    async (accessToken, refreshToken, profile, done) => {
        try {
            await ensureConnected();
            let user = await UserModel.findOne({ githubId: profile.id });
            if (user) return done(null, user);

            const email = profile.emails?.[0]?.value;
            if (email) {
                user = await UserModel.findOne({ email });
                if (user) {
                    user.githubId = profile.id;
                    if (!user.avatar) user.avatar = profile.photos?.[0]?.value;
                    await user.save({ validateBeforeSave: false });
                    return done(null, user);
                }
            }

            const displayName = profile.displayName || profile.username || 'GitHub User';
            const nameParts = displayName.trim().split(/\s+/);
            const firstName = nameParts[0] || 'User';
            const lastName = nameParts.slice(1).join(' ') || '';

            user = await UserModel.create({
                githubId: profile.id,
                firstName,
                lastName,
                username: profile.username || displayName,
                email,
                avatar: profile.photos?.[0]?.value,
            });

            done(null, user);
        } catch (err) {
            done(err, null);
        }
    }
);

export const facebookStrategy = new FacebookStrategy(
    {
        clientID: process.env.FACEBOOK_APP_ID || 'dummy_fb_id',
        clientSecret: process.env.FACEBOOK_APP_SECRET || 'dummy_fb_secret',
        callbackURL: resolveCallbackUrl(process.env.FACEBOOK_CALLBACK_URL, '/api/auth/facebook/callback'),
        proxy: true,
        profileFields: ['id', 'displayName', 'name', 'emails', 'photos'],
    },
    async (accessToken, refreshToken, profile, done) => {
        try {
            await ensureConnected();
            let user = await UserModel.findOne({ facebookId: profile.id });
            if (user) return done(null, user);

            const email = profile.emails?.[0]?.value;
            if (email) {
                user = await UserModel.findOne({ email });
                if (user) {
                    user.facebookId = profile.id;
                    if (!user.avatar) user.avatar = profile.photos?.[0]?.value;
                    await user.save({ validateBeforeSave: false });
                    return done(null, user);
                }
            }

            const displayName = profile.displayName || `${profile.name?.givenName || ''} ${profile.name?.familyName || ''}`.trim() || 'Facebook User';
            const firstName = profile.name?.givenName || displayName.split(' ')[0] || 'Facebook';
            const lastName = profile.name?.familyName || displayName.split(' ').slice(1).join(' ') || 'User';

            user = await UserModel.create({
                facebookId: profile.id,
                firstName,
                lastName,
                username: profile.username || displayName.replace(/\s+/g, '_').toLowerCase() || `fb_${profile.id}`,
                email,
                avatar: profile.photos?.[0]?.value,
            });

            done(null, user);
        } catch (err) {
            done(err, null);
        }
    }
);