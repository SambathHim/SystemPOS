import asyncHandler from 'express-async-handler';
import SettingsModel from '../models/settingsModel.js';
import UserModel from '../models/userModel.js';
import { DEFAULT_SETTINGS } from '../utils/defaultMartData.js';
import { isDBConnected } from '../config/database.js';
import bcrypt from 'bcryptjs';

const fallbackUserSettings = new Map();

export const getSettings = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    if (!isDBConnected()) {
        if (!fallbackUserSettings.has(userId)) {
            fallbackUserSettings.set(userId, { ...DEFAULT_SETTINGS });
        }
        return res.json({
            success: true,
            data: fallbackUserSettings.get(userId)
        });
    }

    const user = await UserModel.findById(userId).select('username firstName +password');
    const isOAuthAccount = Boolean(user && !user.password);

    let settings = await SettingsModel.findOne({ owner: userId });
    if (!settings) {
        const defaultName = user?.username ? `${user.username}'s Mart` : DEFAULT_SETTINGS.storeName;
        const cashier = user?.firstName || user?.username || DEFAULT_SETTINGS.cashierName;

        settings = await SettingsModel.create({
            ...DEFAULT_SETTINGS,
            storeName: defaultName,
            cashierName: cashier,
            merchantPin: '1234',
            incomePin: '1234',
            // OAuth (Google/Facebook) users have no password and get prompted to create their PIN once
            pinConfigured: !isOAuthAccount,
            owner: userId
        });
    } else if (!settings.merchantPin) {
        // Auto-heal empty/missing PIN for older documents
        settings.merchantPin = settings.incomePin || '1234';
        if (!settings.incomePin) settings.incomePin = settings.merchantPin;
        await settings.save();
    }

    const needsPinSetup =
        settings.pinConfigured === false ||
        (isOAuthAccount && settings.pinConfigured !== true && (!settings.merchantPin || settings.merchantPin === '1234'));

    // Security: Do NOT expose raw PIN in general settings response
    const safeData = settings.toObject ? settings.toObject() : { ...settings };
    delete safeData.merchantPin;
    delete safeData.incomePin;
    safeData.hasMerchantPin = !needsPinSetup;
    safeData.needsPinSetup = needsPinSetup;
    safeData.isOAuthAccount = isOAuthAccount;

    return res.json({
        success: true,
        data: safeData
    });
});

export const updateSettings = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const updateData = { ...req.body };
    delete updateData.owner;
    // Security: PIN can only be changed via authenticated reset-pin endpoint
    delete updateData.merchantPin;
    delete updateData.incomePin;

    if (updateData.taxRate !== undefined) {
        updateData.taxRate = parseFloat(updateData.taxRate) || 0;
    }
    if (updateData.khrExchangeRate !== undefined) {
        updateData.khrExchangeRate = parseFloat(updateData.khrExchangeRate) || 4100;
    }

    if (!isDBConnected()) {
        const current = fallbackUserSettings.get(userId) || { ...DEFAULT_SETTINGS };
        const updated = { ...current, ...updateData };
        fallbackUserSettings.set(userId, updated);
        const safeFallback = { ...updated };
        delete safeFallback.merchantPin;
        delete safeFallback.incomePin;
        return res.json({
            success: true,
            data: safeFallback,
            message: 'Settings updated successfully'
        });
    }

    let settings = await SettingsModel.findOne({ owner: userId });
    if (!settings) {
        settings = await SettingsModel.create({ ...DEFAULT_SETTINGS, ...updateData, owner: userId });
    } else {
        Object.assign(settings, updateData);
        await settings.save();
    }

    const safeSettings = settings.toObject ? settings.toObject() : { ...settings };
    delete safeSettings.merchantPin;
    delete safeSettings.incomePin;

    return res.json({
        success: true,
        data: safeSettings,
        message: 'Settings updated successfully'
    });
});

export const resetSettings = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    fallbackUserSettings.set(userId, { ...DEFAULT_SETTINGS });

    if (isDBConnected()) {
        await SettingsModel.deleteMany({ owner: userId });
        await SettingsModel.create({ ...DEFAULT_SETTINGS, owner: userId });
    }

    const safeDefaults = { ...DEFAULT_SETTINGS };
    delete safeDefaults.merchantPin;
    delete safeDefaults.incomePin;

    return res.json({
        success: true,
        data: safeDefaults,
        message: 'Settings reset to default successfully'
    });
});

export const verifyOwnerPin = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { pin } = req.body;
    const input = String(pin || '').trim();

    if (!input) {
        return res.status(400).json({ success: false, message: 'PIN or account password is required' });
    }

    let settings = isDBConnected()
        ? await SettingsModel.findOne({ owner: userId })
        : fallbackUserSettings.get(userId);

    const validPin = String(settings?.merchantPin || settings?.incomePin || '1234').trim();

    // 1. Direct match with configured owner security PIN
    if (input === validPin) {
        return res.json({
            success: true,
            verified: true
        });
    }

    // 2. Also allow unlocking with the owner's master account login password
    if (isDBConnected()) {
        const user = await UserModel.findById(userId).select('+password');
        if (user && user.password && (await bcrypt.compare(input, user.password))) {
            return res.json({
                success: true,
                verified: true,
                unlockedWithPassword: true
            });
        }
    }

    return res.status(400).json({
        success: false,
        message: 'Incorrect PIN or account password'
    });
});

export const setupInitialPin = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const cleanPin = String(req.body?.newPin || '').trim();
    if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 6 || !/^\d+$/.test(cleanPin)) {
        return res.status(400).json({
            success: false,
            message: 'PIN must be between 4 and 6 numeric digits'
        });
    }

    if (!isDBConnected()) {
        const current = fallbackUserSettings.get(userId) || { ...DEFAULT_SETTINGS };
        if (current.pinConfigured === true) {
            return res.status(403).json({ success: false, message: 'Merchant PIN is already configured' });
        }
        current.merchantPin = cleanPin;
        current.incomePin = cleanPin;
        current.pinConfigured = true;
        fallbackUserSettings.set(userId, current);
        return res.json({ success: true, needsPinSetup: false, message: 'Merchant PIN created successfully' });
    }

    const user = await UserModel.findById(userId).select('+password');
    const isOAuthAccount = Boolean(user && !user.password);
    let settings = await SettingsModel.findOne({ owner: userId });

    if (!settings) {
        settings = await SettingsModel.create({
            ...DEFAULT_SETTINGS,
            merchantPin: cleanPin,
            incomePin: cleanPin,
            pinConfigured: true,
            owner: userId
        });
        return res.json({ success: true, needsPinSetup: false, message: 'Merchant PIN created successfully' });
    }

    const canSetup =
        settings.pinConfigured === false ||
        (isOAuthAccount && settings.pinConfigured !== true && (!settings.merchantPin || settings.merchantPin === '1234'));

    if (!canSetup) {
        return res.status(403).json({
            success: false,
            message: 'Merchant PIN is already configured. Use Change PIN in Store Settings instead.'
        });
    }

    settings.merchantPin = cleanPin;
    settings.incomePin = cleanPin;
    settings.pinConfigured = true;
    await settings.save();

    return res.json({
        success: true,
        needsPinSetup: false,
        message: 'Merchant PIN created successfully'
    });
});

export const resetOwnerPin = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { newPin, password } = req.body;
    const cleanPin = String(newPin || '').trim();
    const credential = String(password || '').trim();

    if (!credential) {
        return res.status(400).json({
            success: false,
            message: 'Owner account login password (or current PIN for Google/Facebook accounts) is required'
        });
    }

    if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 6 || !/^\d+$/.test(cleanPin)) {
        return res.status(400).json({
            success: false,
            message: 'New PIN must be between 4 and 6 numeric digits'
        });
    }

    if (isDBConnected()) {
        const user = await UserModel.findById(userId).select('+password');
        const settings = await SettingsModel.findOne({ owner: userId });

        if (user && user.password) {
            if (!(await bcrypt.compare(credential, user.password))) {
                return res.status(401).json({
                    success: false,
                    message: 'Incorrect owner account password. Only the registered account owner can change the PIN.'
                });
            }
        } else {
            // OAuth users have no login password -> verify against their current Merchant PIN
            const currentPin = String(settings?.merchantPin || settings?.incomePin || '1234').trim();
            if (credential !== currentPin) {
                return res.status(401).json({
                    success: false,
                    message: 'Incorrect current Merchant PIN.'
                });
            }
        }
    }

    if (isDBConnected()) {
        let settings = await SettingsModel.findOne({ owner: userId });
        if (!settings) {
            settings = await SettingsModel.create({
                ...DEFAULT_SETTINGS,
                merchantPin: cleanPin,
                incomePin: cleanPin,
                pinConfigured: true,
                owner: userId
            });
        } else {
            settings.merchantPin = cleanPin;
            settings.incomePin = cleanPin;
            settings.pinConfigured = true;
            await settings.save();
        }
    } else {
        const current = fallbackUserSettings.get(userId) || { ...DEFAULT_SETTINGS };
        current.merchantPin = cleanPin;
        current.incomePin = cleanPin;
        current.pinConfigured = true;
        fallbackUserSettings.set(userId, current);
    }

    return res.json({
        success: true,
        message: 'Owner PIN updated successfully'
    });
});
