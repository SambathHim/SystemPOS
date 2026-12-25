import asyncHandler from 'express-async-handler';
import bcrypt from 'bcryptjs';
import OrderModel from '../models/orderModel.js';
import ProductModel from '../models/productModel.js';
import SettingsModel from '../models/settingsModel.js';
import UserModel from '../models/userModel.js';
import { isDBConnected } from '../config/database.js';

// In-memory fallback orders if database not connected
const fallbackOrders = [];

export const getAllOrders = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { timeframe, search } = req.query;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = todayStart - 7 * 24 * 60 * 60 * 1000;

    if (!isDBConnected()) {
        let list = fallbackOrders.filter(o => o.owner === userId || !o.owner);
        if (timeframe === 'today') {
            list = list.filter(o => new Date(o.timestamp).getTime() >= todayStart);
        } else if (timeframe === 'week') {
            list = list.filter(o => new Date(o.timestamp).getTime() >= sevenDaysAgo);
        }
        if (search) {
            const q = search.trim().toLowerCase();
            list = list.filter(o =>
                o.orderId.toLowerCase().includes(q) ||
                o.paymentMethod.toLowerCase().includes(q) ||
                (o.cashier && o.cashier.toLowerCase().includes(q)) ||
                o.items.some(i => i.name.toLowerCase().includes(q))
            );
        }
        return res.json({ success: true, data: list });
    }

    const query = { owner: userId };

    if (timeframe === 'today') {
        query.timestamp = { $gte: new Date(todayStart) };
    } else if (timeframe === 'week') {
        query.timestamp = { $gte: new Date(sevenDaysAgo) };
    }

    if (search) {
        const searchRegex = new RegExp(search.trim(), 'i');
        query.$or = [
            { orderId: searchRegex },
            { paymentMethod: searchRegex },
            { cashier: searchRegex },
            { 'items.name': searchRegex }
        ];
    }

    const orders = await OrderModel.find(query).sort({ timestamp: -1 });

    const formatted = orders.map(o => ({
        id: o.orderId,
        orderId: o.orderId,
        _id: o._id,
        timestamp: o.timestamp,
        items: o.items,
        subtotal: o.subtotal,
        discount: o.discount,
        tax: o.tax,
        total: o.total,
        paymentMethod: o.paymentMethod,
        currency: o.currency || (o.currencyCode === 'KHR' ? '៛' : '$'),
        currencyCode: o.currencyCode || (o.currency === '៛' ? 'KHR' : 'USD'),
        exchangeRate: o.exchangeRate || 4100,
        totalUSD: o.totalUSD || (o.currencyCode === 'KHR' ? o.total / (o.exchangeRate || 4100) : o.total),
        totalKHR: o.totalKHR || (o.currencyCode === 'KHR' ? o.total : o.total * (o.exchangeRate || 4100)),
        subtotalUSD: o.subtotalUSD,
        subtotalKHR: o.subtotalKHR,
        taxUSD: o.taxUSD,
        taxKHR: o.taxKHR,
        discountUSD: o.discountUSD,
        discountKHR: o.discountKHR,
        amountTendered: o.amountTendered,
        change: o.change,
        cashier: o.cashier,
        status: o.status,
        refundReason: o.refundReason || '',
        refundedAt: o.refundedAt || null
    }));

    return res.json({
        success: true,
        data: formatted
    });
});

export const getOrderById = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { id } = req.params;

    if (!isDBConnected()) {
        const found = fallbackOrders.find(o => (o.orderId === id || o.id === id) && (o.owner === userId || !o.owner));
        if (found) return res.json({ success: true, data: found });
        return res.status(404).json({ success: false, message: 'Order not found' });
    }

    let order = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
        order = await OrderModel.findOne({ _id: id, owner: userId });
    }
    if (!order) {
        order = await OrderModel.findOne({ orderId: id, owner: userId });
    }

    if (!order) {
        return res.status(404).json({ success: false, message: 'Order not found' });
    }

    return res.json({
        success: true,
        data: {
            id: order.orderId,
            orderId: order.orderId,
            _id: order._id,
            timestamp: order.timestamp,
            items: order.items,
            subtotal: order.subtotal,
            discount: order.discount,
            tax: order.tax,
            total: order.total,
            paymentMethod: order.paymentMethod,
            currency: order.currency || (order.currencyCode === 'KHR' ? '៛' : '$'),
            currencyCode: order.currencyCode || (order.currency === '៛' ? 'KHR' : 'USD'),
            exchangeRate: order.exchangeRate || 4100,
            totalUSD: order.totalUSD || (order.currencyCode === 'KHR' ? order.total / (order.exchangeRate || 4100) : order.total),
            totalKHR: order.totalKHR || (order.currencyCode === 'KHR' ? order.total : order.total * (order.exchangeRate || 4100)),
            subtotalUSD: order.subtotalUSD,
            subtotalKHR: order.subtotalKHR,
            taxUSD: order.taxUSD,
            taxKHR: order.taxKHR,
            discountUSD: order.discountUSD,
            discountKHR: order.discountKHR,
            amountTendered: order.amountTendered,
            change: order.change,
            cashier: order.cashier,
            status: order.status,
            refundReason: order.refundReason || '',
            refundedAt: order.refundedAt || null
        }
    });
});

export const createOrder = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const {
        items,
        subtotal,
        discount,
        tax,
        total,
        paymentMethod,
        amountTendered,
        change,
        cashier,
        currency,
        currencyCode,
        exchangeRate,
        totalUSD,
        totalKHR,
        subtotalUSD,
        subtotalKHR,
        taxUSD,
        taxKHR,
        discountUSD,
        discountKHR
    } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'Order must contain at least one item.'
        });
    }

    const orderId = 'ORD-' + Math.floor(10000 + Math.random() * 90000);
    const orderTimestamp = new Date();
    const rate = parseFloat(exchangeRate) || 4100;
    const code = String(currencyCode || (currency === '៛' ? 'KHR' : 'USD')).toUpperCase();
    const sym = currency || (code === 'KHR' ? '៛' : '$');

    const formattedItems = items.map(item => ({
        id: item.id || item.productId,
        name: item.name,
        price: parseFloat(item.price) || 0,
        cost: parseFloat(item.cost) || 0,
        quantity: parseInt(item.quantity, 10) || 1,
        subtotal: parseFloat((item.subtotal || item.price * item.quantity).toFixed(2)),
        priceUSD: item.priceUSD != null ? parseFloat(item.priceUSD) : (code === 'KHR' ? parseFloat(((item.price || 0) / rate).toFixed(2)) : parseFloat(item.price || 0)),
        priceKHR: item.priceKHR != null ? Math.round(item.priceKHR) : (code === 'KHR' ? Math.round(item.price || 0) : Math.round((item.price || 0) * rate)),
        subtotalUSD: item.subtotalUSD != null ? parseFloat(item.subtotalUSD) : (code === 'KHR' ? parseFloat(((item.subtotal || item.price * item.quantity) / rate).toFixed(2)) : parseFloat((item.price * item.quantity).toFixed(2))),
        subtotalKHR: item.subtotalKHR != null ? Math.round(item.subtotalKHR) : (code === 'KHR' ? Math.round(item.subtotal || item.price * item.quantity) : Math.round((item.price * item.quantity) * rate)),
        image: item.image || '',
        barcode: item.barcode || ''
    }));

    const computedTotalUSD = totalUSD != null ? parseFloat(totalUSD) : (code === 'KHR' ? parseFloat(((total || 0) / rate).toFixed(2)) : parseFloat(total || 0));
    const computedTotalKHR = totalKHR != null ? Math.round(totalKHR) : (code === 'KHR' ? Math.round(total || 0) : Math.round((total || 0) * rate));

    const computedSubtotalUSD = subtotalUSD != null ? parseFloat(subtotalUSD) : (code === 'KHR' ? parseFloat(((subtotal || 0) / rate).toFixed(2)) : parseFloat(subtotal || 0));
    const computedSubtotalKHR = subtotalKHR != null ? Math.round(subtotalKHR) : (code === 'KHR' ? Math.round(subtotal || 0) : Math.round((subtotal || 0) * rate));

    const computedTaxUSD = taxUSD != null ? parseFloat(taxUSD) : (code === 'KHR' ? parseFloat(((tax || 0) / rate).toFixed(2)) : parseFloat(tax || 0));
    const computedTaxKHR = taxKHR != null ? Math.round(taxKHR) : (code === 'KHR' ? Math.round(tax || 0) : Math.round((tax || 0) * rate));

    const computedDiscountUSD = discountUSD != null ? parseFloat(discountUSD) : (code === 'KHR' ? parseFloat(((discount || 0) / rate).toFixed(2)) : parseFloat(discount || 0));
    const computedDiscountKHR = discountKHR != null ? Math.round(discountKHR) : (code === 'KHR' ? Math.round(discount || 0) : Math.round((discount || 0) * rate));

    // Stock decrement strictly for THIS user's inventory
    if (isDBConnected()) {
        for (const item of formattedItems) {
            try {
                await ProductModel.findOneAndUpdate(
                    {
                        owner: userId,
                        $or: [
                            { customId: item.id },
                            { barcode: item.barcode },
                            ...(item.id && item.id.match?.(/^[0-9a-fA-F]{24}$/) ? [{ _id: item.id }] : [])
                        ],
                        stock: { $gt: 0 }
                    },
                    { $inc: { stock: -item.quantity } }
                );
            } catch (err) {
                console.error(`Error decrementing stock for user ${userId} item ${item.name}:`, err.message);
            }
        }

        const newOrder = new OrderModel({
            orderId,
            owner: userId,
            timestamp: orderTimestamp,
            items: formattedItems,
            subtotal: parseFloat(subtotal || 0),
            discount: parseFloat(discount || 0),
            tax: parseFloat(tax || 0),
            total: parseFloat(total || 0),
            paymentMethod: paymentMethod || 'Cash',
            currency: sym,
            currencyCode: code,
            exchangeRate: rate,
            totalUSD: computedTotalUSD,
            totalKHR: computedTotalKHR,
            subtotalUSD: computedSubtotalUSD,
            subtotalKHR: computedSubtotalKHR,
            taxUSD: computedTaxUSD,
            taxKHR: computedTaxKHR,
            discountUSD: computedDiscountUSD,
            discountKHR: computedDiscountKHR,
            amountTendered: parseFloat(amountTendered || total || 0),
            change: parseFloat(change || 0),
            cashier: cashier || 'Cashier 01',
            status: 'Completed'
        });

        await newOrder.save();

        return res.status(201).json({
            success: true,
            data: {
                id: newOrder.orderId,
                orderId: newOrder.orderId,
                _id: newOrder._id,
                timestamp: newOrder.timestamp,
                items: newOrder.items,
                subtotal: newOrder.subtotal,
                discount: newOrder.discount,
                tax: newOrder.tax,
                total: newOrder.total,
                paymentMethod: newOrder.paymentMethod,
                currency: newOrder.currency,
                currencyCode: newOrder.currencyCode,
                exchangeRate: newOrder.exchangeRate,
                totalUSD: newOrder.totalUSD,
                totalKHR: newOrder.totalKHR,
                subtotalUSD: newOrder.subtotalUSD,
                subtotalKHR: newOrder.subtotalKHR,
                taxUSD: newOrder.taxUSD,
                taxKHR: newOrder.taxKHR,
                discountUSD: newOrder.discountUSD,
                discountKHR: newOrder.discountKHR,
                amountTendered: newOrder.amountTendered,
                change: newOrder.change,
                cashier: newOrder.cashier,
                status: newOrder.status
            },
            message: 'Order created successfully'
        });
    }

    // In-memory fallback
    const memoryOrder = {
        id: orderId,
        orderId,
        owner: userId,
        timestamp: orderTimestamp.toISOString(),
        items: formattedItems,
        subtotal: parseFloat(subtotal || 0),
        discount: parseFloat(discount || 0),
        tax: parseFloat(tax || 0),
        total: parseFloat(total || 0),
        paymentMethod: paymentMethod || 'Cash',
        currency: sym,
        currencyCode: code,
        exchangeRate: rate,
        totalUSD: computedTotalUSD,
        totalKHR: computedTotalKHR,
        subtotalUSD: computedSubtotalUSD,
        subtotalKHR: computedSubtotalKHR,
        taxUSD: computedTaxUSD,
        taxKHR: computedTaxKHR,
        discountUSD: computedDiscountUSD,
        discountKHR: computedDiscountKHR,
        amountTendered: parseFloat(amountTendered || total || 0),
        change: parseFloat(change || 0),
        cashier: cashier || 'Cashier 01',
        status: 'Completed'
    };
    fallbackOrders.unshift(memoryOrder);

    return res.status(201).json({
        success: true,
        data: memoryOrder,
        message: 'Order recorded successfully'
    });
});

export const getOrderStats = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { timeframe } = req.query;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = todayStart - 7 * 24 * 60 * 60 * 1000;

    let orders = [];
    if (isDBConnected()) {
        const query = { owner: userId, status: { $nin: ['Refunded', 'Cancelled'] } };
        if (timeframe === 'today') query.timestamp = { $gte: new Date(todayStart) };
        else if (timeframe === 'week') query.timestamp = { $gte: new Date(sevenDaysAgo) };
        orders = await OrderModel.find(query);
    } else {
        orders = fallbackOrders.filter(o => (o.owner === userId || !o.owner) && o.status !== 'Refunded' && o.status !== 'Cancelled');
        if (timeframe === 'today') orders = orders.filter(o => new Date(o.timestamp).getTime() >= todayStart);
        else if (timeframe === 'week') orders = orders.filter(o => new Date(o.timestamp).getTime() >= sevenDaysAgo);
    }

    const totalRevenue = orders.reduce((sum, o) => sum + (o.total || 0), 0);
    const totalOrdersCount = orders.length;
    const averageBasket = totalOrdersCount === 0 ? 0 : totalRevenue / totalOrdersCount;

    const paymentBreakdown = { Cash: 0, 'QR Code': 0, Card: 0 };
    orders.forEach(o => {
        if (paymentBreakdown[o.paymentMethod] !== undefined) {
            paymentBreakdown[o.paymentMethod] += o.total || 0;
        }
    });

    return res.json({
        success: true,
        data: {
            totalRevenue: parseFloat(totalRevenue.toFixed(2)),
            totalOrdersCount,
            averageBasket: parseFloat(averageBasket.toFixed(2)),
            paymentBreakdown
        }
    });
});

export const getIncomeStats = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { timeframe = '1month' } = req.query;

    const now = new Date();
    let startDate = new Date();

    if (timeframe === 'today' || timeframe === '1day') {
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    } else if (timeframe === '1month') {
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (timeframe === '3months') {
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    } else if (timeframe === '6months') {
        startDate = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
    } else if (timeframe === '1year') {
        startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    } else if (timeframe === 'all') {
        startDate = new Date(0); // Beginning of epoch
    } else {
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    let orders = [];
    let products = [];

    if (isDBConnected()) {
        orders = await OrderModel.find({
            owner: userId,
            status: { $nin: ['Refunded', 'Cancelled'] },
            timestamp: { $gte: startDate }
        }).sort({ timestamp: -1 });

        products = await ProductModel.find({ owner: userId });
    } else {
        orders = fallbackOrders.filter(o => 
            (o.owner === userId || !o.owner) && 
            o.status !== 'Refunded' &&
            o.status !== 'Cancelled' &&
            new Date(o.timestamp).getTime() >= startDate.getTime()
        );
    }

    // Build a product cost lookup map in case older orders lacked item.cost
    const productCostMap = new Map();
    products.forEach(p => {
        if (p.customId) productCostMap.set(p.customId, p.cost || 0);
        if (p._id) productCostMap.set(String(p._id), p.cost || 0);
        if (p.name) productCostMap.set(p.name.toLowerCase().trim(), p.cost || 0);
        if (p.barcode) productCostMap.set(p.barcode, p.cost || 0);
    });

    let totalRevenue = 0;
    let totalCost = 0;
    const productProfits = new Map();
    const timelineMap = new Map();
    const defaultRate = 4100;

    orders.forEach(order => {
        const orderDate = new Date(order.timestamp);
        let timeKey = '';
        if (timeframe === 'today' || timeframe === '1day') {
            timeKey = `${String(orderDate.getHours()).padStart(2, '0')}:00`;
        } else if (timeframe === '1month' || timeframe === '3months') {
            timeKey = orderDate.toISOString().slice(0, 10); // YYYY-MM-DD
        } else {
            timeKey = orderDate.toISOString().slice(0, 7); // YYYY-MM
        }

        const orderRate = parseFloat(order.exchangeRate) || defaultRate;
        const isKhrOrder =
            order.currencyCode === 'KHR' ||
            order.currency === '៛' ||
            String(order.currency).toUpperCase() === 'KHR' ||
            (!order.currencyCode && parseFloat(order.total) > 500);

        let orderRevenue = 0;
        let orderCost = 0;

        (order.items || []).forEach(item => {
            const qty = parseInt(item.quantity, 10) || 1;

            // 1. Resolve unit selling price in USD base
            let unitPriceUSD = 0;
            if (item.priceUSD != null && !isNaN(parseFloat(item.priceUSD))) {
                unitPriceUSD = parseFloat(item.priceUSD);
            } else if (isKhrOrder || parseFloat(item.price) > 500) {
                unitPriceUSD = (parseFloat(item.price) || 0) / orderRate;
            } else {
                unitPriceUSD = parseFloat(item.price) || 0;
            }

            // 2. Resolve wholesale unit cost in USD base
            let unitCostUSD = parseFloat(item.cost);
            if (isNaN(unitCostUSD) || unitCostUSD === 0) {
                unitCostUSD = productCostMap.get(item.id) ??
                       productCostMap.get(item.barcode) ??
                       productCostMap.get(item.name?.toLowerCase?.()?.trim?.()) ?? 0;
            }
            if (unitCostUSD > 500 && isKhrOrder) {
                unitCostUSD = unitCostUSD / orderRate;
            }

            const rev = unitPriceUSD * qty;
            const cogs = unitCostUSD * qty;
            const profit = rev - cogs;

            orderRevenue += rev;
            orderCost += cogs;

            // Product aggregation
            const pKey = item.name || 'Unknown Item';
            if (!productProfits.has(pKey)) {
                productProfits.set(pKey, {
                    name: item.name,
                    category: item.category || 'General',
                    unitsSold: 0,
                    revenue: 0,
                    cost: 0,
                    profit: 0,
                    unitPrice: unitPriceUSD,
                    unitCost: unitCostUSD,
                    unitProfit: unitPriceUSD - unitCostUSD,
                    image: item.image || ''
                });
            }
            const pEntry = productProfits.get(pKey);
            pEntry.unitsSold += qty;
            pEntry.revenue += rev;
            pEntry.cost += cogs;
            pEntry.profit += profit;
            pEntry.unitPrice = unitPriceUSD;
            pEntry.unitCost = unitCostUSD;
            pEntry.unitProfit = unitPriceUSD - unitCostUSD;
        });

        // Account for discount on revenue in USD
        let discountUSD = 0;
        if (order.discountUSD != null && !isNaN(parseFloat(order.discountUSD))) {
            discountUSD = parseFloat(order.discountUSD);
        } else if (isKhrOrder) {
            discountUSD = (parseFloat(order.discount) || 0) / orderRate;
        } else {
            discountUSD = parseFloat(order.discount) || 0;
        }

        const netOrderRevenue = Math.max(0, orderRevenue - discountUSD);
        totalRevenue += netOrderRevenue;
        totalCost += orderCost;

        // Timeline aggregation
        if (!timelineMap.has(timeKey)) {
            timelineMap.set(timeKey, { date: timeKey, revenue: 0, cost: 0, income: 0, count: 0 });
        }
        const tEntry = timelineMap.get(timeKey);
        tEntry.revenue += netOrderRevenue;
        tEntry.cost += orderCost;
        tEntry.income += (netOrderRevenue - orderCost);
        tEntry.count += 1;
    });

    const totalIncome = totalRevenue - totalCost;
    const profitMargin = totalRevenue > 0 ? (totalIncome / totalRevenue) * 100 : 0;
    const totalOrdersCount = orders.length;
    const averageIncomePerOrder = totalOrdersCount > 0 ? (totalIncome / totalOrdersCount) : 0;

    // Sort top profitable products
    const topProducts = Array.from(productProfits.values())
        .sort((a, b) => b.profit - a.profit)
        .slice(0, 15)
        .map(p => ({
            ...p,
            revenue: parseFloat(p.revenue.toFixed(2)),
            cost: parseFloat(p.cost.toFixed(2)),
            profit: parseFloat(p.profit.toFixed(2)),
            unitPrice: parseFloat(p.unitPrice.toFixed(2)),
            unitCost: parseFloat(p.unitCost.toFixed(2)),
            unitProfit: parseFloat(p.unitProfit.toFixed(2)),
            margin: p.revenue > 0 ? parseFloat(((p.profit / p.revenue) * 100).toFixed(1)) : 0
        }));

    // Sort timeline chronologically
    const timeline = Array.from(timelineMap.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(t => ({
            ...t,
            revenue: parseFloat(t.revenue.toFixed(2)),
            cost: parseFloat(t.cost.toFixed(2)),
            income: parseFloat(t.income.toFixed(2))
        }));

    return res.json({
        success: true,
        data: {
            timeframe,
            exchangeRate: defaultRate,
            totalRevenue: parseFloat(totalRevenue.toFixed(2)),
            totalCost: parseFloat(totalCost.toFixed(2)),
            totalIncome: parseFloat(totalIncome.toFixed(2)),
            totalRevenueUSD: parseFloat(totalRevenue.toFixed(2)),
            totalCostUSD: parseFloat(totalCost.toFixed(2)),
            totalIncomeUSD: parseFloat(totalIncome.toFixed(2)),
            totalRevenueKHR: Math.round(totalRevenue * defaultRate),
            totalCostKHR: Math.round(totalCost * defaultRate),
            totalIncomeKHR: Math.round(totalIncome * defaultRate),
            profitMargin: parseFloat(profitMargin.toFixed(1)),
            totalOrdersCount,
            averageIncomePerOrder: parseFloat(averageIncomePerOrder.toFixed(2)),
            topProducts,
            timeline
        }
    });
});

/**
 * POST /api/orders/:id/refund
 * Void/Refund an order (requires Owner PIN or master password) and restore item stock.
 */
export const refundOrder = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { id } = req.params;
    const { pin, reason = '' } = req.body || {};
    const inputPin = String(pin || '').trim();

    if (!inputPin) {
        return res.status(400).json({ success: false, message: 'Merchant PIN or account password is required' });
    }

    // Verify Merchant PIN or owner master account password server-side
    let verified = false;
    if (isDBConnected()) {
        const settings = await SettingsModel.findOne({ owner: userId });
        const validPin = String(settings?.merchantPin || settings?.incomePin || '1234').trim();
        if (inputPin === validPin) {
            verified = true;
        } else {
            const user = await UserModel.findById(userId).select('+password');
            if (user && user.password && (await bcrypt.compare(inputPin, user.password))) {
                verified = true;
            }
        }
    } else {
        verified = inputPin === '1234';
    }

    if (!verified) {
        return res.status(403).json({ success: false, message: 'Incorrect Merchant PIN or password' });
    }

    const cleanReason = String(reason || '').trim().slice(0, 200);
    const refundedAt = new Date();

    if (!isDBConnected()) {
        const found = fallbackOrders.find(o => (o.orderId === id || o.id === id) && (o.owner === userId || !o.owner));
        if (!found) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }
        if (found.status === 'Refunded' || found.status === 'Cancelled') {
            return res.status(400).json({ success: false, message: 'Order has already been refunded or cancelled' });
        }
        found.status = 'Refunded';
        found.refundReason = cleanReason;
        found.refundedAt = refundedAt;
        return res.json({ success: true, data: found, message: 'Order refunded successfully' });
    }

    let order = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
        order = await OrderModel.findOne({ _id: id, owner: userId });
    }
    if (!order) {
        order = await OrderModel.findOne({ orderId: id, owner: userId });
    }

    if (!order) {
        return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.status === 'Refunded' || order.status === 'Cancelled') {
        return res.status(400).json({ success: false, message: 'Order has already been refunded or cancelled' });
    }

    // Restore product stock for every line item belonging to this store owner
    let restoredItems = 0;
    for (const item of order.items || []) {
        const qty = parseInt(item.quantity, 10) || 0;
        if (qty <= 0) continue;
        try {
            const updated = await ProductModel.findOneAndUpdate(
                {
                    owner: userId,
                    $or: [
                        ...(item.id ? [{ customId: item.id }] : []),
                        ...(item.barcode ? [{ barcode: item.barcode }] : []),
                        ...(item.id && String(item.id).match(/^[0-9a-fA-F]{24}$/) ? [{ _id: item.id }] : [])
                    ]
                },
                { $inc: { stock: qty } }
            );
            if (updated) restoredItems += qty;
        } catch (err) {
            console.error(`Error restoring stock for user ${userId} item ${item.name}:`, err.message);
        }
    }

    order.status = 'Refunded';
    order.refundReason = cleanReason;
    order.refundedAt = refundedAt;
    await order.save();

    return res.json({
        success: true,
        data: {
            id: order.orderId,
            orderId: order.orderId,
            _id: order._id,
            status: order.status,
            refundReason: order.refundReason,
            refundedAt: order.refundedAt,
            restoredUnits: restoredItems
        },
        message: 'Order refunded and stock restored successfully'
    });
});
