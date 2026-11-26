import UserModel from "../models/userModel.js";
import asyncHandler from 'express-async-handler';
import bcrypt from 'bcryptjs';
import { isDBConnected } from "../config/database.js";

export const getAllUsers = asyncHandler(async (req, res) => {
    if (!isDBConnected()) {
        return res.json({
            data: [],
            meta: {
                currentPage: 1,
                totalPages: 1,
                totalItems: 0,
                itemsPerPage: 10,
                hasNextPage: false,
                hasPrevPage: false
            }
        });
    }

    const query = {};

    const sortBy = req.query.sort
        ? req.query.sort.split(' ').join(' ')
        : '-createdAt';

    const minAge = parseInt(req.query.minAge);
    const maxAge = parseInt(req.query.maxAge);

    if (minAge || maxAge) {
        query.age = {};
        if (minAge) query.age.$gte = Number(minAge);
        if (maxAge) query.age.$lte = Number(maxAge);
    }

    const limit = parseInt(req.query.limit) || 10;
    const page = parseInt(req.query.page) || 1;
    const skip = (page - 1) * limit;

    const total = await UserModel.countDocuments(query);
    const users = await UserModel.find(query).limit(limit).skip(skip).sort(sortBy);

    return res.json({
        data: users,
        meta: {
            currentPage: page,
            totalPages: Math.ceil(total / limit) || 1,
            totalItems: total,
            itemsPerPage: limit,
            hasNextPage: page < Math.ceil(total / limit),
            hasPrevPage: page > 1
        }
    });
});

export const getUserById = asyncHandler(async (req, res) => {
    const userId = req.params.id;
    if (!isDBConnected()) {
        return res.status(404).json({ success: false, message: 'Database disconnected' });
    }
    const user = await UserModel.findById(userId);
    if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
    }
    return res.json(user);
});

export const getDashboardStats = asyncHandler(async (req, res) => {
    if (!isDBConnected()) {
        return res.json({
            success: true,
            totalUsers: 0,
            recentUsers: []
        });
    }

    const totalUsers = await UserModel.countDocuments();
    const recentUsers = await UserModel.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .select('firstName lastName email role createdAt avatar username');

    return res.json({
        success: true,
        totalUsers,
        recentUsers
    });
});

export const createUser = asyncHandler(async (req, res) => {
    const {
        firstName, lastName, dateOfBirth, username, age, email, profile, password
    } = req.body;

    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const user = new UserModel({
        firstName,
        lastName,
        dateOfBirth,
        username,
        age: age || 18,
        email,
        profile,
        password: hashedPassword
    });
    await user.save();
    res.status(201).json({
        success: true,
        data: user,
        message: 'User created successfully'
    });
});

export const updateUser = asyncHandler(async (req, res) => {
    const user = await UserModel.findByIdAndUpdate(
        req.params.id,
        req.body,
        {
            new: true,
            runValidators: true
        }
    );

    if (!user) {
        return res.status(404).json({
            success: false,
            error: 'User not found'
        });
    }

    res.status(200).json({
        success: true,
        data: user,
        message: 'User updated successfully'
    });
});

export const deleteUser = asyncHandler(async (req, res) => {
    const user = await UserModel.findByIdAndDelete(req.params.id);

    if (!user) {
        return res.status(404).json({
            success: false,
            error: 'User not found'
        });
    }

    res.status(200).json({
        success: true,
        data: {},
        message: 'User deleted successfully'
    });
});