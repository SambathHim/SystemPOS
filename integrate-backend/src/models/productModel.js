import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
    {
        customId: {
            type: String,
            trim: true,
            index: true
        },
        name: {
            type: String,
            required: [true, 'Product name is required'],
            trim: true,
        },
        category: {
            type: String,
            required: [true, 'Category is required'],
            trim: true,
            default: 'Beverages',
        },
        price: {
            type: Number,
            required: [true, 'Price is required'],
            min: [0, 'Price must be non-negative'],
        },
        cost: {
            type: Number,
            default: 0,
            min: [0, 'Cost must be non-negative'],
        },
        stock: {
            type: Number,
            default: 0,
            min: [0, 'Stock must be non-negative'],
        },
        barcode: {
            type: String,
            trim: true,
            sparse: true,
        },
        image: {
            type: String,
            trim: true,
            default: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300&auto=format&fit=crop&q=80',
        },
        description: {
            type: String,
            trim: true,
        },
        isArchived: {
            type: Boolean,
            default: false,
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
                ret.id = ret.customId || ret._id.toString();
                delete ret.owner;
                return ret;
            }
        },
        toObject: {
            virtuals: true,
            transform: (doc, ret) => {
                ret.id = ret.customId || ret._id.toString();
                return ret;
            }
        },
    }
);

productSchema.virtual('id').get(function () {
    return this.customId || this._id.toString();
});

const ProductModel = mongoose.model('Product', productSchema);
productSchema.index({ owner: 1, barcode: 1 }, { unique: true, sparse: true });

export default ProductModel;
