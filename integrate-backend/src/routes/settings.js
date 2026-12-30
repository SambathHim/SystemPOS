import express from 'express';
import {
    getSettings,
    resetSettings,
    updateSettings,
    verifyOwnerPin,
    resetOwnerPin,
    setupInitialPin
} from '../controllers/settingsController.js';
import { verifyJWT } from '../middlewares/index.js';

const settingsRouter = express.Router();

// All settings routes require authentication to ensure user store privacy
settingsRouter.use(verifyJWT);

settingsRouter.get('/', getSettings);
settingsRouter.put('/', updateSettings);
settingsRouter.post('/reset', resetSettings);
settingsRouter.post('/verify-pin', verifyOwnerPin);
settingsRouter.post('/setup-pin', setupInitialPin);
settingsRouter.post('/reset-pin', resetOwnerPin);

export default settingsRouter;
