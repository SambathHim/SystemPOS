import express from 'express';
import { createFileLocalSingle, createFileS3 } from '../controllers/fileController.js';
import { verifyJWT } from '../middlewares/index.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const fileRouter = express.Router();

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer disk storage for local file saving
const diskStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
    }
});

const imageFileFilter = (req, file, cb) => {
    // Strictly validate extension and MIME type. Disallow SVG to avoid Stored XSS.
    const allowedExtensions = /^\.(jpe?g|png|gif|webp)$/i;
    const allowedMimes = /^image\/(jpeg|png|gif|webp)$/i;

    const extname = allowedExtensions.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedMimes.test(file.mimetype);

    if (extname && mimetype) {
        return cb(null, true);
    } else {
        cb(new Error('Only valid image files (jpg, jpeg, png, gif, webp) are allowed!'));
    }
};

const uploadDisk = multer({
    storage: diskStorage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: imageFileFilter
});

const uploadS3 = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: imageFileFilter
});

// Middleware supporting 'file', 'image', or any field name safely
const handleUploadFields = (req, res, next) => {
    uploadDisk.any()(req, res, (err) => {
        if (err) {
            return res.status(400).json({ success: false, message: err.message });
        }
        if (req.files && req.files.length > 0) {
            req.file = req.files[0];
        }
        next();
    });
};

// Require authentication for file uploads
fileRouter.post('/upload', verifyJWT, handleUploadFields, createFileLocalSingle);
fileRouter.post('/upload-local-single', verifyJWT, handleUploadFields, createFileLocalSingle);
fileRouter.post('/upload-s3', verifyJWT, uploadS3.single('file'), createFileS3);

export default fileRouter;