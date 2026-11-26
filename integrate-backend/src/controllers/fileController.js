import FileModel from '../models/fileModel.js';
import asyncHandler from 'express-async-handler';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import path from 'path';
import { isDBConnected } from '../config/database.js';

function getS3Client() {
    const region = (process.env.AWS_REGION || 'ap-southeast-2').trim();
    return new S3Client({
        region,
        credentials: {
            accessKeyId: (process.env.AWS_ACCESS_KEY_ID || '').trim(),
            secretAccessKey: (process.env.AWS_SECRET_ACCESS_KEY || '').trim(),
        }
    });
}

export const createFileS3 = asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) {
        return res.status(400).json({ success: false, error: "No file uploaded!" });
    }

    const bucket = (process.env.AWS_S3_BUCKET || '').trim();
    const region = (process.env.AWS_REGION || 'ap-southeast-2').trim();
    if (!bucket || !process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
        return res.status(503).json({ success: false, message: "AWS S3 is not configured" });
    }

    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const key = `uploads/${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`;
    const params = {
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype
    };
    const command = new PutObjectCommand(params);

    await getS3Client().send(command);

    const { buffer, ...rest } = req.file;
    const newFile = rest;
    const url = `https://${bucket}.s3.${region}.amazonaws.com/${key}`;

    if (isDBConnected()) {
        try {
            await FileModel.create({
                filename: req.file.originalname,
                size: req.file.size,
                type: req.file.mimetype,
                url: url
            });
        } catch (dbErr) {
            console.warn('Could not record S3 file in database:', dbErr.message);
        }
    }

    return res.json({
        success: true,
        message: "Upload to S3 successful",
        url: url,
        fullUrl: url,
        file: newFile
    });
});

export const createFileLocalSingle = asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: 'No file was uploaded'
        });
    }

    const host = req.get('host');
    const protocol = req.protocol;
    const relativeUrl = `/uploads/${req.file.filename}`;
    const fullUrl = `${protocol}://${host}${relativeUrl}`;

    if (isDBConnected()) {
        try {
            await FileModel.create({
                filename: req.file.filename,
                size: req.file.size,
                type: req.file.mimetype,
                url: relativeUrl
            });
        } catch (dbErr) {
            console.warn('Could not record file in database:', dbErr.message);
        }
    }

    return res.json({
        success: true,
        message: 'File uploaded successfully',
        url: relativeUrl,
        fullUrl: fullUrl,
        filename: req.file.filename,
        originalName: req.file.originalname,
        size: req.file.size,
        mimetype: req.file.mimetype
    });
});