import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema({
    id: String,
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
    },
    name: {
        type: String,
        required: true,
    },
    price: {
        type: Number,
        required: true,
        min: 0,
    },
    cost: {
        type: Number,
        default: 0,
        min: 0,
    },
    quantity: {
        type: Number,
        required: true,
        min: 1,
    },
    subtotal: {
        type: Number,
        required: true,
        min: 0,
    },
    priceUSD: Number,
    priceKHR: Number,
    subtotalUSD: Number,
    subtotalKHR: Number,
    image: String,
    barcode: String,
}, { _id: false });

const orderSchema = new mongoose.Schema(
    {
        orderId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        timestamp: {
            type: Date,
            default: Date.now,
        },
        items: [orderItemSchema],
        subtotal: {
            type: Number,
            required: true,
            min: 0,
        },
        discount: {
            type: Number,
            default: 0,
            min: 0,
        },
        tax: {
            type: Number,
            default: 0,
            min: 0,
        },
        total: {
            type: Number,
            required: true,
            min: 0,
        },
        paymentMethod: {
            type: String,
            default: 'Cash',
        },
        currency: {
            type: String,
            default: '$',
        },
        currencyCode: {
            type: String,
            default: 'USD',
        },
        exchangeRate: {
            type: Number,
            default: 4100,
        },
        totalUSD: {
            type: Number,
            default: 0,
        },
        totalKHR: {
            type: Number,
            default: 0,
        },
        subtotalUSD: {
            type: Number,
            default: 0,
        },
        subtotalKHR: {
            type: Number,
            default: 0,
        },
        taxUSD: {
            type: Number,
            default: 0,
        },
        taxKHR: {
            type: Number,
            default: 0,
        },
        discountUSD: {
            type: Number,
            default: 0,
        },
        discountKHR: {
            type: Number,
            default: 0,
        },
        amountTendered: {
            type: Number,
            default: 0,
            min: 0,
        },
        change: {
            type: Number,
            default: 0,
            min: 0,
        },
        cashier: {
            type: String,
            default: 'Cashier 01',
        },
        cashierUser: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
        },
        status: {
            type: String,
            enum: ['Completed', 'Pending', 'Cancelled', 'Refunded'],
            default: 'Completed',
        },
        refundReason: {
            type: String,
            default: '',
            trim: true,
        },
        refundedAt: {
            type: Date,
        },
        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },
    },
    {
        timestamps: true,
        toJSON: {
            virtuals: true,
            transform: (doc, ret) => {
                ret.id = ret.orderId || ret._id.toString();
                return ret;
            }
        },
        toObject: {
            virtuals: true,
            transform: (doc, ret) => {
                ret.id = ret.orderId || ret._id.toString();
                delete ret.owner; 
                return ret;
            }
        },
    }
);

orderSchema.virtual('id').get(function () {
    return this.orderId || this._id.toString();
});

const OrderModel = mongoose.model('Order', orderSchema);
orderSchema.index({ owner: 1, orderId: 1 }, { unique: true });

export default OrderModel;
