import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import {
    createProduct,
    deleteProduct,
    getAllProducts,
    getCategories,
    getProductById,
    quickRestock,
    seedProducts,
    updateProduct,
    uploadProductImage,
    bulkDeleteProducts
} from '../controllers/productController.js';
import { verifyJWT } from '../middlewares/index.js';

const productRouter = express.Router();

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const diskStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `prod-${uniqueSuffix}${ext}`);
    }
});

const upload = multer({
    storage: diskStorage,
    limits: { fileSize: 10 * 1024 * 1024 }
});

const optionalUpload = (req, res, next) => {
    upload.single('image')(req, res, (err) => {
        if (err) {
            return upload.single('file')(req, res, () => next());
        }
        if (!req.file) {
            return upload.single('file')(req, res, () => next());
        }
        next();
    });
};

// All product routes require authentication to ensure user privacy
productRouter.use(verifyJWT);

productRouter.get('/', getAllProducts);
productRouter.get('/categories', getCategories);
productRouter.post('/seed', seedProducts);
productRouter.post('/bulk-delete', bulkDeleteProducts);
productRouter.post('/upload-image', optionalUpload, uploadProductImage);

productRouter.get('/:id', getProductById);
productRouter.post('/', optionalUpload, createProduct);
productRouter.put('/:id', optionalUpload, updateProduct);
productRouter.patch('/:id/restock', quickRestock);
productRouter.delete('/:id', deleteProduct);

export default productRouter;
