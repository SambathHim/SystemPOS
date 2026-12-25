import asyncHandler from 'express-async-handler'
import UserModel from '../models/userModel.js'
import SettingsModel from '../models/settingsModel.js'
import { DEFAULT_SETTINGS } from '../utils/defaultMartData.js'
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken'

const generateToken = (userId, payload, secret, expire) => {
    console.log("Role")
    console.log({ sub: userId, ...payload })
    return jwt.sign({ sub: userId, role: payload.role }, secret, {
        issuer: 'TFDServer',
        expiresIn: expire
    })
}

const generateRefreshToken = (userId, secret, expire) => {

    return jwt.sign({ sub: userId }, secret, {
        issuer: 'TFDServer',
        expiresIn: expire
    })
}

export const isProductionEnv = () => {
    return (
        process.env.NODE_ENV === 'production' ||
        process.env.NODE_ENV === 'prod' ||
        Boolean(process.env.DOMAIN_NAME) ||
        Boolean(process.env.VERCEL)
    );
};

export const getFrontendRedirectUrl = () => {
    const deployed = Boolean(process.env.DOMAIN_NAME || process.env.VERCEL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL);
    if (process.env.FRONTEND_URL && !(deployed && process.env.FRONTEND_URL.includes('localhost'))) {
        return process.env.FRONTEND_URL.replace(/\/+$/, '');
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
    return (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
};

export const getAuthCookieOptions = () => {
    const isProd = isProductionEnv();
    const domain = (process.env.COOKIE_DOMAIN || process.env.DOMAIN_NAME || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');

    const options = {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? (process.env.COOKIE_SAME_SITE || 'lax') : 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
    };

    if (domain && !domain.includes('localhost') && !/^\d+\.\d+\.\d+\.\d+$/.test(domain)) {
        options.domain = domain.startsWith('.') ? domain : `.${domain}`;
    }

    return options;
};

export const register = asyncHandler(async (req, res) => {
    const { name, email, password, ownerPin, merchantPin } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            success: false,
            message: "Email and password are required"
        });
    }

    // Check if user already exists
    const existingUser = await UserModel.findOne({ email });
    if (existingUser) {
        return res.status(400).json({
            success: false,
            message: "Email is already registered"
        });
    }

    let firstName = name ? name.trim() : "";
    let lastName = "";
    if (firstName.includes(" ")) {
        const parts = firstName.split(/\s+/);
        firstName = parts[0];
        lastName = parts.slice(1).join(" ");
    }
    if (!firstName) {
        firstName = email.split("@")[0];
    }

    // Hash password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const user = new UserModel({
        firstName,
        lastName,
        username: name || email.split("@")[0],
        email,
        password: hashedPassword,
        role: "user"
    });

    const initialPin = String(ownerPin || merchantPin || '1234').trim() || '1234';
    try {
        await SettingsModel.create({
            ...DEFAULT_SETTINGS,
            storeName: `${firstName}'s Mart`,
            cashierName: firstName,
            merchantPin: initialPin,
            incomePin: initialPin,
            owner: user._id
        });
    } catch (e) {
        console.warn('Initial settings creation note:', e.message);
    }

    const token = generateToken(
        user._id,
        {
            role: user.role,
            email: user.email,
            username: user.username
        },
        process.env.JWT_SECRET,
        process.env.JWT_EXPIRE_IN
    );

    const refreshToken = generateRefreshToken(
        user._id,
        process.env.JWT_REFRESH_SECRET,
        process.env.JWT_REFRESH_EXPIRE_IN
    );

    user.refreshToken = refreshToken;
    await user.save();

    res.cookie('refreshToken', refreshToken, getAuthCookieOptions());

    const { password: pwd, ...userWithoutPassword } = user.toObject();

    return res.status(201).json({
        success: true,
        message: "User registered successfully",
        token,
        accessToken: token,
        refreshToken,
        merchantPin: initialPin,
        user: userWithoutPassword
    });
});

export const login = asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ success: false, message: "Email and password required" });
    }

    const user = await UserModel.findOne({ email }).select('+password');
    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(400).json({ success: false, message: "Invalid email or password" });
    }

    const accessToken = generateToken(
        user._id, 
        { role: user.role }, 
        process.env.JWT_SECRET, 
        process.env.JWT_EXPIRE_IN
    );
    
    const refreshToken = generateRefreshToken(
        user._id, 
        process.env.JWT_REFRESH_SECRET, 
        process.env.JWT_REFRESH_EXPIRE_IN
    );

    user.refreshToken = refreshToken;
    await user.save();

    const isProduction = isProductionEnv();

    // Set refresh token in HttpOnly cookie with domain awareness
    res.cookie('refreshToken', refreshToken, getAuthCookieOptions());

    const { password: pwd, refreshToken: rToken, ...userWithoutSecrets } = user.toObject();

    return res.json({
        success: true,
        accessToken,
        user: userWithoutSecrets
    });
});

export const refresh = asyncHandler(async (req, res) => {
    const token = req.cookies?.refreshToken;
    if (!token) {
        return res.status(401).json({ success: false, message: "No refresh token provided" });
    }

    try {
        const decode = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
        const user = await UserModel.findById(decode.sub).select('refreshToken role');

        if (!user || user.refreshToken !== token) {
            return res.status(403).json({ success: false, message: "Invalid or revoked refresh token" });
        }

        const accessToken = generateToken(
            user._id,
            { role: user.role },
            process.env.JWT_SECRET,
            process.env.JWT_EXPIRE_IN
        );

        return res.json({ success: true, accessToken });
    } catch (err) {
        return res.status(403).json({ success: false, message: "Expired or invalid refresh token" });
    }
});

export const logout = asyncHandler(async (req, res) => {
    const token = req.cookies?.refreshToken;
    if (token) {
        const user = await UserModel.findOne({ refreshToken: token }).select('refreshToken');
        if (user) {
            user.refreshToken = undefined;
            await user.save();
        }
    }
    const cookieOpts = getAuthCookieOptions();
    res.clearCookie('refreshToken', cookieOpts.domain ? { domain: cookieOpts.domain } : undefined);
    return res.json({ success: true, message: 'Logged out successfully' });
});

export const googleCallBack = asyncHandler(async (req, res) => {
    const user = req.user;
    const frontendTarget = getFrontendRedirectUrl();

    if (!user) {
        return res.redirect(`${frontendTarget}/login?error=AuthenticationFailed`);
    }

    const accessToken = generateToken(
        user._id,
        {
            role: user.role,
            email: user.email,
            username: user.username
        },
        process.env.JWT_SECRET,
        process.env.JWT_EXPIRE_IN
    );

    const refreshToken = generateRefreshToken(
        user._id,
        process.env.JWT_REFRESH_SECRET,
        process.env.JWT_REFRESH_EXPIRE_IN
    );

    user.refreshToken = refreshToken;
    await user.save();

    res.cookie('refreshToken', refreshToken, getAuthCookieOptions());

    return res.redirect(`${frontendTarget}/login?token=${encodeURIComponent(accessToken)}`);
});

export const facebookCallBack = asyncHandler(async (req, res) => {
    const user = req.user;
    const frontendTarget = getFrontendRedirectUrl();

    if (!user) {
        return res.redirect(`${frontendTarget}/login?error=AuthenticationFailed`);
    }

    const accessToken = generateToken(
        user._id,
        {
            role: user.role,
            email: user.email,
            username: user.username
        },
        process.env.JWT_SECRET,
        process.env.JWT_EXPIRE_IN
    );

    const refreshToken = generateRefreshToken(
        user._id,
        process.env.JWT_REFRESH_SECRET,
        process.env.JWT_REFRESH_EXPIRE_IN
    );

    user.refreshToken = refreshToken;
    await user.save();

    res.cookie('refreshToken', refreshToken, getAuthCookieOptions());

    return res.redirect(`${frontendTarget}/login?token=${encodeURIComponent(accessToken)}`);
});

export const githubCallBack = asyncHandler(async (req, res) => {
    const user = req.user;
    const frontendTarget = getFrontendRedirectUrl();

    if (!user) {
        return res.redirect(`${frontendTarget}/login?error=AuthenticationFailed`);
    }

    const accessToken = generateToken(
        user._id,
        {
            role: user.role,
            email: user.email,
            username: user.username
        },
        process.env.JWT_SECRET,
        process.env.JWT_EXPIRE_IN
    );

    const refreshToken = generateRefreshToken(
        user._id,
        process.env.JWT_REFRESH_SECRET,
        process.env.JWT_REFRESH_EXPIRE_IN
    );

    user.refreshToken = refreshToken;
    await user.save();

    res.cookie('refreshToken', refreshToken, getAuthCookieOptions());

    return res.redirect(`${frontendTarget}/login?token=${encodeURIComponent(accessToken)}`);
});