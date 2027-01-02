import asyncHandler from 'express-async-handler';
import ProductModel from '../models/productModel.js';
import UserModel from '../models/userModel.js';
import { DEFAULT_PRODUCTS } from '../utils/defaultMartData.js';
import { isDBConnected } from '../config/database.js';

// Auto-seed user products if user has 0 products
const ensureUserProductsSeeded = async (userId) => {
    if (!isDBConnected() || !userId) return;
    try {
        const count = await ProductModel.countDocuments({ owner: userId });
        if (count === 0) {
            console.log(`🌱 Seeding individualized mart catalog for user ${userId}...`);
            const userProducts = DEFAULT_PRODUCTS.map((p, idx) => ({
                ...p,
                customId: `prod_${userId.toString().slice(-4)}_${idx + 1}`,
                owner: userId
            }));
            await ProductModel.insertMany(userProducts);
            console.log(`✅ Individualized catalog created for user ${userId}!`);
        }
    } catch (e) {
        console.error('Error auto-seeding user products:', e.message);
    }
};

export const getAllProducts = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    await ensureUserProductsSeeded(userId);

    const { search, category, lowStock } = req.query;

    if (!isDBConnected()) {
        let result = [...DEFAULT_PRODUCTS];
        if (category && category !== 'All') {
            result = result.filter(p => p.category.toLowerCase() === category.toLowerCase());
        }
        if (search) {
            const q = search.trim().toLowerCase();
            result = result.filter(p =>
                p.name.toLowerCase().includes(q) ||
                (p.barcode && p.barcode.includes(q)) ||
                p.category.toLowerCase().includes(q)
            );
        }
        if (lowStock === 'true' || lowStock === true) {
            result = result.filter(p => p.stock <= 10);
        }
        return res.json({
            success: true,
            data: result.map(p => ({ ...p, id: p.customId || p._id }))
        });
    }

    const query = {
        owner: userId,
        isArchived: { $ne: true }
    };

    if (category && category !== 'All') {
        query.category = category;
    }

    if (search) {
        const searchRegex = new RegExp(search.trim(), 'i');
        query.$or = [
            { name: searchRegex },
            { barcode: searchRegex },
            { category: searchRegex }
        ];
    }

    if (lowStock === 'true' || lowStock === true) {
        query.stock = { $lte: 10 };
    }

    const products = await ProductModel.find(query).sort({ createdAt: -1 });

    const formatted = products.map(p => ({
        id: p.customId || p._id.toString(),
        _id: p._id,
        customId: p.customId,
        name: p.name,
        category: p.category,
        price: p.price,
        cost: p.cost,
        stock: p.stock,
        barcode: p.barcode,
        image: p.image,
        description: p.description
    }));

    return res.json({
        success: true,
        data: formatted
    });
});

export const getProductById = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    const { id } = req.params;

    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    if (!isDBConnected()) {
        const fallback = DEFAULT_PRODUCTS.find(p => p.customId === id);
        if (fallback) return res.json({ success: true, data: fallback });
        return res.status(404).json({ success: false, message: 'Product not found' });
    }

    let product = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
        product = await ProductModel.findOne({ _id: id, owner: userId });
    }
    if (!product) {
        product = await ProductModel.findOne({
            owner: userId,
            $or: [{ customId: id }, { barcode: id }]
        });
    }

    if (!product) {
        return res.status(404).json({
            success: false,
            message: 'Product not found'
        });
    }

    return res.json({
        success: true,
        data: {
            id: product.customId || product._id.toString(),
            _id: product._id,
            name: product.name,
            category: product.category,
            price: product.price,
            cost: product.cost,
            stock: product.stock,
            barcode: product.barcode,
            image: product.image,
            description: product.description
        }
    });
});

export const createProduct = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { name, category, price, cost, stock, barcode, customId, description } = req.body;

    if (!name || price === undefined || price === null || price === '') {
        return res.status(400).json({
            success: false,
            message: 'Product name and selling price are required.'
        });
    }

    let imageUrl = req.body.image;
    if (req.file) {
        const host = req.get('host');
        const protocol = req.protocol;
        imageUrl = `${protocol}://${host}/uploads/${req.file.filename}`;
    }
    if (!imageUrl) {
        imageUrl = 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300&auto=format&fit=crop&q=80';
    }

    const generatedBarcode = barcode?.trim() || String(Math.floor(100000000000 + Math.random() * 900000000000));
    const generatedCustomId = customId || 'prod_' + Date.now();

    if (!isDBConnected()) {
        const localProduct = {
            id: generatedCustomId,
            customId: generatedCustomId,
            name: name.trim(),
            category: category?.trim() || 'Beverages',
            price: parseFloat(price) || 0,
            cost: parseFloat(cost) || 0,
            stock: parseInt(stock, 10) || 0,
            barcode: generatedBarcode,
            image: imageUrl,
            description: description?.trim() || '',
            owner: userId
        };
        DEFAULT_PRODUCTS.unshift(localProduct);
        return res.status(201).json({
            success: true,
            data: localProduct,
            message: 'Product created (stored in memory)'
        });
    }

    const product = new ProductModel({
        customId: generatedCustomId,
        owner: userId,
        name: name.trim(),
        category: category?.trim() || 'Beverages',
        price: parseFloat(price) || 0,
        cost: parseFloat(cost) || 0,
        stock: parseInt(stock, 10) || 0,
        barcode: generatedBarcode,
        image: imageUrl,
        description: description?.trim() || ''
    });

    await product.save();

    return res.status(201).json({
        success: true,
        data: {
            id: product.customId || product._id.toString(),
            _id: product._id,
            name: product.name,
            category: product.category,
            price: product.price,
            cost: product.cost,
            stock: product.stock,
            barcode: product.barcode,
            image: product.image,
            description: product.description
        },
        message: 'Product created successfully'
    });
});

export const updateProduct = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { id } = req.params;
    const updateData = { ...req.body };

    if (req.file) {
        const host = req.get('host');
        const protocol = req.protocol;
        updateData.image = `${protocol}://${host}/uploads/${req.file.filename}`;
    }

    if (updateData.price !== undefined) updateData.price = parseFloat(updateData.price) || 0;
    if (updateData.cost !== undefined) updateData.cost = parseFloat(updateData.cost) || 0;
    if (updateData.stock !== undefined) updateData.stock = parseInt(updateData.stock, 10) || 0;
    if (updateData.name) updateData.name = updateData.name.trim();
    if (updateData.category) updateData.category = updateData.category.trim();

    delete updateData.owner; // Do not allow changing product owner

    if (!isDBConnected()) {
        const index = DEFAULT_PRODUCTS.findIndex(p => p.customId === id || p.id === id);
        if (index !== -1) {
            DEFAULT_PRODUCTS[index] = { ...DEFAULT_PRODUCTS[index], ...updateData };
            return res.json({ success: true, data: DEFAULT_PRODUCTS[index] });
        }
        return res.status(404).json({ success: false, message: 'Product not found' });
    }

    let product = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
        product = await ProductModel.findOneAndUpdate({ _id: id, owner: userId }, updateData, { new: true });
    }
    if (!product) {
        product = await ProductModel.findOneAndUpdate({ customId: id, owner: userId }, updateData, { new: true });
    }

    if (!product) {
        return res.status(404).json({
            success: false,
            message: 'Product not found or unauthorized'
        });
    }

    return res.json({
        success: true,
        data: {
            id: product.customId || product._id.toString(),
            _id: product._id,
            name: product.name,
            category: product.category,
            price: product.price,
            cost: product.cost,
            stock: product.stock,
            barcode: product.barcode,
            image: product.image,
            description: product.description
        },
        message: 'Product updated successfully'
    });
});

export const deleteProduct = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { id } = req.params;

    if (!isDBConnected()) {
        const index = DEFAULT_PRODUCTS.findIndex(p => p.customId === id || p.id === id);
        if (index !== -1) {
            DEFAULT_PRODUCTS.splice(index, 1);
            return res.json({ success: true, message: 'Product deleted successfully' });
        }
        return res.status(404).json({ success: false, message: 'Product not found' });
    }

    let product = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
        product = await ProductModel.findOneAndDelete({ _id: id, owner: userId });
    }
    if (!product) {
        product = await ProductModel.findOneAndDelete({ customId: id, owner: userId });
    }

    if (!product) {
        return res.status(404).json({
            success: false,
            message: 'Product not found or unauthorized'
        });
    }

    return res.json({
        success: true,
        message: 'Product deleted successfully'
    });
});

export const bulkDeleteProducts = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).filter(Boolean) : [];
    if (ids.length === 0) {
        return res.status(400).json({ success: false, message: 'No product IDs provided' });
    }

    if (!isDBConnected()) {
        const idSet = new Set(ids);
        let removed = 0;
        for (let i = DEFAULT_PRODUCTS.length - 1; i >= 0; i--) {
            if (idSet.has(DEFAULT_PRODUCTS[i].customId) || idSet.has(DEFAULT_PRODUCTS[i].id)) {
                DEFAULT_PRODUCTS.splice(i, 1);
                removed++;
            }
        }
        return res.json({ success: true, deletedCount: removed, message: `${removed} product(s) deleted` });
    }

    const objectIds = ids.filter(id => /^[0-9a-fA-F]{24}$/.test(id));
    const result = await ProductModel.deleteMany({
        owner: userId,
        $or: [
            { customId: { $in: ids } },
            ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : [])
        ]
    });

    return res.json({
        success: true,
        deletedCount: result.deletedCount || 0,
        message: `${result.deletedCount || 0} product(s) deleted successfully`
    });
});

export const quickRestock = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { id } = req.params;
    const qty = parseInt(req.body.qty, 10) || 10;

    if (!isDBConnected()) {
        const product = DEFAULT_PRODUCTS.find(p => p.customId === id || p.id === id);
        if (product) {
            product.stock += qty;
            return res.json({ success: true, data: product });
        }
        return res.status(404).json({ success: false, message: 'Product not found' });
    }

    let product = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
        product = await ProductModel.findOneAndUpdate({ _id: id, owner: userId }, { $inc: { stock: qty } }, { new: true });
    }
    if (!product) {
        product = await ProductModel.findOneAndUpdate({ customId: id, owner: userId }, { $inc: { stock: qty } }, { new: true });
    }

    if (!product) {
        return res.status(404).json({ success: false, message: 'Product not found or unauthorized' });
    }

    return res.json({
        success: true,
        data: {
            id: product.customId || product._id.toString(),
            _id: product._id,
            name: product.name,
            stock: product.stock
        },
        message: `Restocked +${qty} units`
    });
});

export const getCategories = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    const defaultCats = ['Beverages', 'Snacks', 'Dairy', 'Pantry', 'Bakery', 'Fresh', 'Personal Care'];

    if (!isDBConnected() || !userId) {
        const set = new Set([...defaultCats, ...DEFAULT_PRODUCTS.map(p => p.category)]);
        return res.json({ success: true, data: Array.from(set) });
    }

    const dbCategories = await ProductModel.distinct('category', { owner: userId, isArchived: { $ne: true } });
    const combined = Array.from(new Set([...defaultCats, ...dbCategories].filter(Boolean)));

    return res.json({
        success: true,
        data: combined
    });
});

export const uploadProductImage = asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: 'No image file uploaded'
        });
    }

    const host = req.get('host');
    const protocol = req.protocol;
    const relativeUrl = `/uploads/${req.file.filename}`;
    const fullUrl = `${protocol}://${host}${relativeUrl}`;

    return res.json({
        success: true,
        url: fullUrl,
        relativeUrl: relativeUrl,
        fullUrl: fullUrl,
        filename: req.file.filename,
        mimetype: req.file.mimetype,
        size: req.file.size
    });
});

export const seedProducts = asyncHandler(async (req, res) => {
    const userId = req.userId || req.user?.sub;
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    if (!isDBConnected()) {
        return res.json({
            success: true,
            message: 'In-memory default products ready',
            count: DEFAULT_PRODUCTS.length
        });
    }

    // Delete only THIS user's products
    await ProductModel.deleteMany({ owner: userId });
    const userProducts = DEFAULT_PRODUCTS.map((p, idx) => ({
        ...p,
        customId: `prod_${userId.toString().slice(-4)}_${idx + 1}`,
        owner: userId
    }));
    const inserted = await ProductModel.insertMany(userProducts);

    return res.json({
        success: true,
        message: 'Default mart products seeded for your store successfully',
        count: inserted.length
    });
});
