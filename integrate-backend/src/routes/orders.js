import express from 'express';
import {
    createOrder,
    getAllOrders,
    getOrderById,
    getOrderStats,
    getIncomeStats
} from '../controllers/orderController.js';
import { verifyJWT } from '../middlewares/index.js';

const orderRouter = express.Router();

// All order routes require authentication to ensure user privacy
orderRouter.use(verifyJWT);

orderRouter.get('/', getAllOrders);
orderRouter.get('/stats', getOrderStats);
orderRouter.get('/income', getIncomeStats);
orderRouter.get('/:id', getOrderById);
orderRouter.post('/', createOrder);

export default orderRouter;
