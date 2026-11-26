import express from 'express';
import userRouter from './users.js';
import fileRouter from './files.js';
import authRouter from './auth.js';
import productRouter from './products.js';
import orderRouter from './orders.js';
import settingsRouter from './settings.js';
import scannerRouter from './scanner.js';
import khqrRouter from './khqr.js';

const router = express.Router();

// Mount routers
router.use('/auth', authRouter);
router.use('/users', userRouter);
router.use('/products', productRouter);
router.use('/orders', orderRouter);
router.use('/settings', settingsRouter);
router.use('/files', fileRouter);
router.use('/scanner', scannerRouter);
router.use('/khqr', khqrRouter);

// Health check endpoint
router.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

export default router;