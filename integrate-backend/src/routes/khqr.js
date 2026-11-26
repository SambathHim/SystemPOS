import express from 'express';
import {
    generatePaymentQR,
    checkPaymentStatus,
    simulatePayment,
    getKhqrConfig
} from '../controllers/khqrController.js';
import { optionalAuth } from '../middlewares/index.js';

const khqrRouter = express.Router();

// Allow reading authenticated user's store settings if token present
khqrRouter.use(optionalAuth);

// Generate dynamic KHQR with exact amount for checkout
khqrRouter.post('/generate', generatePaymentQR);

// Check real-time payment status
khqrRouter.post('/check', checkPaymentStatus);

// Simulate payment in demo mode
khqrRouter.post('/simulate-pay', simulatePayment);

// Get current gateway configuration & live key status
khqrRouter.get('/config', getKhqrConfig);

export default khqrRouter;
