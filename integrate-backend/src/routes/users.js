import express from 'express';
import {
    createUser,
    deleteUser,
    getAllUsers,
    getDashboardStats,
    getUserById,
    updateUser
} from '../controllers/userController.js';
import { authorize, createUserValidator, verifyJWT } from '../middlewares/index.js';

const userRouter = express.Router();

// Protected routes (requires valid JWT)
userRouter.use(verifyJWT);

// Authenticated dashboard stats
userRouter.get('/stats', getDashboardStats);

// Authenticated users can fetch users list and single user
userRouter.get('/', getAllUsers);
userRouter.get('/:id', getUserById);

// Admin-only management
userRouter.post('/', authorize('admin'), createUserValidator, createUser);
userRouter.put('/:id', authorize('admin'), updateUser);
userRouter.delete('/:id', authorize('admin'), deleteUser);

export default userRouter;