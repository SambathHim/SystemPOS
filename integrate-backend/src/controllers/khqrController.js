import asyncHandler from 'express-async-handler';
import { generateBakongKHQRPayload, generateQRCodeSVG } from '../utils/khqrGenerator.js';
import SettingsModel from '../models/settingsModel.js';

// In-memory registry of active transactions for status checking & polling
const pendingTransactions = new Map();

/**
 * Check if a valid API KHQR Pro key is present in environment
 */
function isLiveKeyConfigured() {
    const key = process.env.KHQR_API_KEY;
    return Boolean(key && key.trim() && !key.toLowerCase().includes('your_khqr_pro_api_key_here'));
}

function isBakongTokenConfigured() {
    const token = process.env.BAKONG_TOKEN;
    return Boolean(token && token.trim());
}

/**
 * POST /api/khqr/generate
 * Generates a Dynamic KHQR Code for the exact order amount with per-client bank account settings.
 */
export const generatePaymentQR = asyncHandler(async (req, res) => {
    const {
        amount,
        currency = 'USD',
        orderId = `ORD-${Date.now().toString().slice(-6)}`,
        memo = '',
        merchantName: reqMerchantName,
        bakongAccount: reqBakongAccount,
        acquiringBank: reqAcquiringBank,
        merchantCity: reqMerchantCity
    } = req.body;

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
        return res.status(400).json({
            success: false,
            message: 'A valid transaction amount greater than 0 is required'
        });
    }

    // Lookup logged-in client's settings so each store owner has their own KHQR account
    let userSettings = null;
    const userId = req.userId || req.user?.sub;
    if (userId) {
        try {
            userSettings = await SettingsModel.findOne({ owner: userId });
        } catch (e) {
            // DB fallback
        }
    }

    const cleanCurrency = String(currency).toUpperCase() === 'KHR' || currency === '៛' ? 'KHR' : 'USD';
    const configuredAccount = cleanCurrency === 'KHR'
        ? (userSettings?.khqrBakongAccountKhr || userSettings?.khqrBakongAccount)
        : userSettings?.khqrBakongAccount;
    const bakongAccount = (reqBakongAccount || configuredAccount || process.env.KHQR_BAKONG_ACCOUNT || 'merchant_account@bakong').trim();
    const merchantName = (reqMerchantName || userSettings?.khqrMerchantName || userSettings?.storeName || process.env.KHQR_MERCHANT_NAME || 'System POS Mart').trim();
    const merchantCity = (reqMerchantCity || userSettings?.khqrMerchantCity || process.env.KHQR_MERCHANT_CITY || 'Phnom Penh').trim();
    const acquiringBank = (reqAcquiringBank || userSettings?.khqrBank || 'BAKONG').trim();

    const hasLive = isLiveKeyConfigured();
    const apiKey = (process.env.KHQR_API_KEY || '').trim();
    const apiUrl = (process.env.KHQR_API_URL || 'https://apikhqr.com/api/v1').replace(/\/+$/, '');

    // 1. If API KHQR Pro live key is configured, call remote API
    if (hasLive) {
        try {
            console.log(`📡 Calling API KHQR Pro (${apiUrl}) for ${numAmount} ${cleanCurrency} (Account: ${bakongAccount})...`);
            const remoteRes = await fetch(`${apiUrl}/khqr/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-API-Key': apiKey,
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    amount: cleanCurrency === 'KHR' ? Math.round(numAmount) : parseFloat(numAmount.toFixed(2)),
                    currency: cleanCurrency,
                    memo: memo || `Order #${orderId}`,
                    order_id: orderId,
                    bakong_account: bakongAccount,
                    merchant_name: merchantName
                }),
                signal: AbortSignal.timeout(8000)
            });

            if (remoteRes.ok) {
                const json = await remoteRes.json();
                const remoteData = json.data || json;

                const qrString = remoteData.qr || remoteData.qr_code || remoteData.payload;
                let qrImage = remoteData.qr_image || remoteData.qr_image_url || remoteData.image;
                const md5 = remoteData.md5 || remoteData.hash || remoteData.transaction_id;

                // If remote API returned string payload without image, generate SVG
                if (qrString && (!qrImage || (!qrImage.startsWith('data:') && !qrImage.startsWith('http')))) {
                    const svgResult = await generateQRCodeSVG(qrString, { size: 360 });
                    qrImage = svgResult.dataUri;
                }

                // Register in memory map for polling
                if (md5) {
                    pendingTransactions.set(md5, {
                        orderId,
                        amount: numAmount,
                        currency: cleanCurrency,
                        status: 'PENDING',
                        createdAt: Date.now()
                    });
                }

                return res.json({
                    success: true,
                    data: {
                        qr: qrString,
                        qr_image: qrImage,
                        md5: md5 || `md5_${Date.now()}`,
                        deeplink: remoteData.deeplink || remoteData.bakong_deeplink || null,
                        amount: numAmount,
                        currency: cleanCurrency,
                        orderId,
                        merchantName,
                        bakongAccount,
                        acquiringBank,
                        isLive: true,
                        provider: 'API KHQR Pro ($2/mo)'
                    }
                });
            } else {
                const errText = await remoteRes.text().catch(() => '');
                console.warn(`⚠️ API KHQR Pro returned status ${remoteRes.status}: ${errText}. Falling back to standard local KHQR generator.`);
            }
        } catch (remoteErr) {
            console.warn('⚠️ API KHQR Pro connection warning:', remoteErr.message, '. Falling back to standard local KHQR generator.');
        }
    }

    // 2. Local Fallback Generator: Standard Bakong Dynamic EMVCo KHQR
    // Uses the client's own Bakong account and details
    const khqrPayload = generateBakongKHQRPayload({
        bakongAccount,
        merchantName,
        merchantCity,
        acquiringBank,
        amount: numAmount,
        currency: cleanCurrency,
        orderId
    });

    const qrSvg = await generateQRCodeSVG(khqrPayload.qr, { size: 360 });

    // Store in memory map
    pendingTransactions.set(khqrPayload.md5, {
        orderId,
        amount: khqrPayload.amount,
        currency: khqrPayload.currency,
        status: 'PENDING',
        createdAt: Date.now()
    });

    const bakongLive = isBakongTokenConfigured();

    return res.json({
        success: true,
        data: {
            qr: khqrPayload.qr,
            qr_image: qrSvg.dataUri,
            md5: khqrPayload.md5,
            deeplink: null,
            amount: khqrPayload.amount,
            currency: khqrPayload.currency,
            orderId,
            merchantName: khqrPayload.merchantName,
            bakongAccount,
            acquiringBank,
            isLive: bakongLive,
            provider: bakongLive ? 'Bakong Open API (NBC)' : 'Standard Bakong Dynamic KHQR',
            message: bakongLive
                ? 'Generated official NBC Bakong Dynamic KHQR with real-time verification'
                : (hasLive
                    ? 'Temporary fallback: Remote gateway was unreachable'
                    : 'Generated client-specific Bakong KHQR with exact amount')
        }
    });
});

/**
 * POST /api/khqr/check
 * Check real-time payment status using MD5 hash from API KHQR Pro / Bakong.
 */
export const checkPaymentStatus = asyncHandler(async (req, res) => {
    const { md5, orderId } = req.body;

    if (!md5) {
        return res.status(400).json({ success: false, message: 'MD5 hash or transaction ID is required' });
    }

    const hasLive = isLiveKeyConfigured();
    const bakongLive = isBakongTokenConfigured();
    const apiKey = (process.env.KHQR_API_KEY || '').trim();
    const apiUrl = (process.env.KHQR_API_URL || 'https://apikhqr.com/api/v1').replace(/\/+$/, '');

    // 1. If official NBC Bakong Open API token is configured, check transaction by MD5
    if (bakongLive) {
        try {
            const bakongUrl = (process.env.BAKONG_API_URL || 'https://api-bakong.nbc.gov.kh/v1').replace(/\/+$/, '');
            const bakongRes = await fetch(`${bakongUrl}/check_transaction_by_md5`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${process.env.BAKONG_TOKEN.trim()}`
                },
                body: JSON.stringify({ md5 }),
                signal: AbortSignal.timeout(6000)
            });

            if (bakongRes.ok) {
                const json = await bakongRes.json();
                const isPaid = json?.responseCode === 0 && Boolean(json?.data);

                if (isPaid && pendingTransactions.has(md5)) {
                    pendingTransactions.get(md5).status = 'COMPLETED';
                }

                return res.json({
                    success: true,
                    data: {
                        md5,
                        paid: isPaid,
                        status: isPaid ? 'COMPLETED' : 'PENDING',
                        transaction: json?.data || null,
                        isLive: true
                    }
                });
            }
        } catch (err) {
            console.warn('Bakong Open API check warning:', err.message);
        }
    }

    // 2. If API KHQR Pro live key is active, query remote verification endpoint
    if (hasLive) {
        try {
            const verifyRes = await fetch(`${apiUrl}/khqr/check`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-API-Key': apiKey,
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({ md5, order_id: orderId }),
                signal: AbortSignal.timeout(6000)
            });

            if (verifyRes.ok) {
                const json = await verifyRes.json();
                const verifyData = json.data || json;

                const isPaid = verifyData.status === 'PAID' ||
                    verifyData.status === 'COMPLETED' ||
                    verifyData.paid === true ||
                    verifyData.success === true;

                if (isPaid && pendingTransactions.has(md5)) {
                    pendingTransactions.get(md5).status = 'COMPLETED';
                }

                return res.json({
                    success: true,
                    data: {
                        md5,
                        paid: isPaid,
                        status: isPaid ? 'COMPLETED' : 'PENDING',
                        transaction: verifyData,
                        isLive: true
                    }
                });
            }
        } catch (err) {
            console.warn('Live payment check warning:', err.message);
        }
    }

    // 2. Check local pending registry
    const record = pendingTransactions.get(md5);
    const isPaid = record && record.status === 'COMPLETED';

    return res.json({
        success: true,
        data: {
            md5,
            paid: Boolean(isPaid),
            status: isPaid ? 'COMPLETED' : 'PENDING',
            isLive: false,
            message: 'Waiting for customer scan and confirmation'
        }
    });
});

/**
 * POST /api/khqr/simulate-pay
 * Demo/test helper to mark a test transaction as paid for cashiers testing offline.
 */
export const simulatePayment = asyncHandler(async (req, res) => {
    const { md5 } = req.body;
    if (md5 && pendingTransactions.has(md5)) {
        pendingTransactions.get(md5).status = 'COMPLETED';
        return res.json({ success: true, message: 'Test payment simulated successfully' });
    }
    return res.json({ success: true, message: 'Acknowledged' });
});

/**
 * GET /api/khqr/config
 * Returns current store owner's KHQR configuration & exchange rate
 */
export const getKhqrConfig = asyncHandler(async (req, res) => {
    const hasLive = isLiveKeyConfigured();
    const bakongLive = isBakongTokenConfigured();
    const userId = req.userId || req.user?.sub;
    let userSettings = null;
    if (userId) {
        try {
            userSettings = await SettingsModel.findOne({ owner: userId });
        } catch (e) {
            // ignore
        }
    }

    return res.json({
        success: true,
        data: {
            hasLiveKey: hasLive || bakongLive,
            provider: bakongLive ? 'Bakong Open API (NBC)' : 'Standard Bakong Dynamic KHQR',
            merchantName: userSettings?.khqrMerchantName || userSettings?.storeName || process.env.KHQR_MERCHANT_NAME || 'System POS Mart',
            merchantCity: userSettings?.khqrMerchantCity || process.env.KHQR_MERCHANT_CITY || 'Phnom Penh',
            bakongAccount: userSettings?.khqrBakongAccount || process.env.KHQR_BAKONG_ACCOUNT || '',
            bakongAccountKhr: userSettings?.khqrBakongAccountKhr || '',
            acquiringBank: userSettings?.khqrBank || 'BAKONG',
            khrExchangeRate: userSettings?.khrExchangeRate || 4100,
            defaultCurrency: userSettings?.defaultPaymentCurrency || process.env.KHQR_CURRENCY || 'USD'
        }
    });
});
