import 'dotenv/config';
import mongoose from 'mongoose';

export const isDBConnected = () => mongoose.connection.readyState === 1;

let isConnecting = false;
let connectionPromise = null;

export const ensureConnected = async () => {
    if (isDBConnected()) return true;
    if (connectionPromise) {
        return connectionPromise;
    }
    return connectDB();
};

const connectDB = async () => {
    if (isDBConnected()) return true;
    if (isConnecting && connectionPromise) return connectionPromise;

    isConnecting = true;

    const primaryUri = process.env.MONGO_ATLAS;
    const fallbackUri = 'mongodb://127.0.0.1:27017/fullstack-b6';

    const connectOptions = {
        dbName: 'SystemPOS',
        serverSelectionTimeoutMS: 30000,
        connectTimeoutMS: 30000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
    };

    connectionPromise = (async () => {
        if (primaryUri) {
            try {
                console.log('🔄 Attempting connection to MongoDB Atlas...');
                await mongoose.connect(primaryUri, connectOptions);
                console.log('✅ Connected to MongoDB Atlas successfully');
                isConnecting = false;
                return true;
            } catch (error) {
                console.warn('⚠️ MongoDB Atlas connection error:', error.message);
                if (error.message && error.message.includes('SSL alert')) {
                    console.warn('💡 Tip: Your IP address may need to be whitelisted in MongoDB Atlas Network Access (0.0.0.0/0).');
                }
            }
        }

        // Try fallback to local MongoDB if primary wasn't local
        if (primaryUri !== fallbackUri) {
            try {
                console.log('🔄 Attempting fallback connection to local MongoDB (127.0.0.1:27017)...');
                await mongoose.connect(fallbackUri, { ...connectOptions, serverSelectionTimeoutMS: 3000 });
                console.log('✅ Connected to local MongoDB');
                isConnecting = false;
                return true;
            } catch (localError) {
                console.warn('⚠️ Local MongoDB not available:', localError.message);
            }
        }

        isConnecting = false;
        connectionPromise = null;
        console.warn('⚠️ MongoDB connection could not be established. Retrying in 5 seconds...');
        setTimeout(() => connectDB(), 5000);
        return false;
    })();

    return connectionPromise;
};

mongoose.connection.on('connected', () => {
    console.log('✅ Mongoose connected to MongoDB');
});

mongoose.connection.on('error', (err) => {
    console.error('❌ Mongoose connection error:', err.message);
});

mongoose.connection.on('disconnected', () => {
    console.log('⚠️ Mongoose disconnected. Triggering automatic reconnection...');
    setTimeout(() => connectDB(), 3000);
});

export default connectDB;