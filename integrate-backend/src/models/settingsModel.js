import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema(
    {
        storeName: {
            type: String,
            default: 'City Express Mart',
            trim: true,
        },
        branch: {
            type: String,
            default: 'Main City Branch #01',
            trim: true,
        },
        address: {
            type: String,
            default: '123 Boulevard Avenue, Downtown',
            trim: true,
        },
        phone: {
            type: String,
            default: '+1 (555) 234-5678',
            trim: true,
        },
        currency: {
            type: String,
            default: '$',
            trim: true,
        },
        taxRate: {
            type: Number,
            default: 7,
            min: 0,
            max: 100,
        },
        cashierName: {
            type: String,
            default: 'Cashier 01',
            trim: true,
        },
        receiptFooter: {
            type: String,
            default: 'Thank you for shopping at City Express Mart!\nPlease retain this receipt for return within 3 days.',
            trim: true,
        },
        incomePin: {
            type: String,
            default: '',
            trim: true,
        },
        merchantPin: {
            type: String,
            default: '1234',
            trim: true,
        },
        pinConfigured: {
            type: Boolean,
            default: true,
        },
        activeRole: {
            type: String,
            enum: ['merchant', 'staff'],
            default: 'merchant',
        },
        khqrBakongAccount: {
            type: String,
            default: '',
            trim: true,
        },
        khqrBakongAccountKhr: {
            type: String,
            default: '',
            trim: true,
        },
        khqrMerchantName: {
            type: String,
            default: '',
            trim: true,
        },
        khqrMerchantCity: {
            type: String,
            default: 'Phnom Penh',
            trim: true,
        },
        khqrBank: {
            type: String,
            default: 'BAKONG',
            trim: true,
        },
        khrExchangeRate: {
            type: Number,
            default: 4100,
            min: 1,
        },
        defaultPaymentCurrency: {
            type: String,
            enum: ['USD', 'KHR'],
            default: 'USD',
        },
        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true,
            index: true,
        },
    },
    {
        timestamps: true,
        toJSON: { 
            virtuals: true,
            transform: (doc, ret) => {
                    delete ret.owner;
                    return ret;
                }, 
        },
        toObject: { virtuals: true },
    }
);

const SettingsModel = mongoose.model('Settings', settingsSchema);

export default SettingsModel;
