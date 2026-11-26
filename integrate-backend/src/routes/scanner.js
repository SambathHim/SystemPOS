import express from 'express';
import fs from 'fs';
import path from 'path';
import net from 'net';

const scannerRouter = express.Router();

// Path to Barcode to PC Server configuration and scan logs on Windows/macOS/Linux
function getBarcodeToPcConfigPath() {
    if (process.platform === 'win32') {
        const appData = process.env.APPDATA || (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'AppData', 'Roaming') : '');
        return path.join(appData, 'barcode-to-pc-server', 'config.json');
    } else if (process.platform === 'darwin') {
        const home = process.env.HOME || '';
        return path.join(home, 'Library', 'Application Support', 'barcode-to-pc-server', 'config.json');
    } else {
        const home = process.env.HOME || '';
        return path.join(home, '.config', 'barcode-to-pc-server', 'config.json');
    }
}

// Helper to inspect the newest scan record
function getLatestScan() {
    try {
        const configPath = getBarcodeToPcConfigPath();
        if (!fs.existsSync(configPath)) return null;

        const raw = fs.readFileSync(configPath, 'utf8');
        const data = JSON.parse(raw);
        const sessions = data.storage_scan_sessions || [];

        let newestScan = null;
        let maxId = 0;

        for (const session of sessions) {
            if (session.scannings && Array.isArray(session.scannings)) {
                for (const s of session.scannings) {
                    const sid = Number(s.id) || 0;
                    if (sid > maxId) {
                        maxId = sid;
                        const barcodeBlock = s.outputBlocks?.find(b => b.type === 'barcode');
                        const barcode = barcodeBlock?.value || s.displayValue?.trim() || '';
                        newestScan = {
                            id: sid,
                            barcode: String(barcode).trim(),
                            displayValue: s.displayValue,
                            timestamp: sid
                        };
                    }
                }
            }
        }
        return newestScan;
    } catch (err) {
        return null;
    }
}

// Check if port 57891 (Barcode to PC server default TCP port) is active
function checkServerPort() {
    return new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(800);
        socket.once('connect', () => {
            socket.destroy();
            resolve(true);
        });
        socket.once('timeout', () => {
            socket.destroy();
            resolve(false);
        });
        socket.once('error', () => {
            resolve(false);
        });
        socket.connect(57891, '127.0.0.1');
    });
}

// Active SSE client connections
const sseClients = new Set();

function broadcastScan(scanData) {
    const payload = `data: ${JSON.stringify(scanData)}\n\n`;
    for (const res of sseClients) {
        try {
            res.write(payload);
        } catch (e) {
            sseClients.delete(res);
        }
    }
}

// Background poller watching for new scans from Barcode to PC Server
let globalLastScanId = 0;
const initialScan = getLatestScan();
if (initialScan) {
    globalLastScanId = initialScan.id;
}

setInterval(() => {
    if (sseClients.size === 0) return;
    const latest = getLatestScan();
    if (latest && latest.id > globalLastScanId) {
        globalLastScanId = latest.id;
        broadcastScan({
            type: 'scan',
            source: 'barcode-to-pc',
            barcode: latest.barcode,
            id: latest.id,
            timestamp: latest.timestamp
        });
    }
}, 300);

// Status endpoint
scannerRouter.get('/status', async (req, res) => {
    const configPath = getBarcodeToPcConfigPath();
    const configExists = fs.existsSync(configPath);
    const portActive = await checkServerPort();
    const latestScan = getLatestScan();

    return res.json({
        success: true,
        barcodeToPc: {
            installed: configExists,
            serviceRunning: portActive,
            latestScanId: latestScan?.id || null,
            latestBarcode: latestScan?.barcode || null
        }
    });
});

// SSE Stream for real-time barcode scans
scannerRouter.get('/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    // Send initial handshake
    res.write(`data: ${JSON.stringify({ type: 'connected', time: Date.now() })}\n\n`);

    sseClients.add(res);

    req.on('close', () => {
        sseClients.delete(res);
    });
});

// Manual / simulated scan submission
scannerRouter.post('/scan', (req, res) => {
    const { barcode } = req.body;
    const clean = String(barcode || '').trim();
    if (!clean) {
        return res.status(400).json({ success: false, message: 'Barcode is required' });
    }

    broadcastScan({
        type: 'scan',
        source: 'manual',
        barcode: clean,
        id: Date.now(),
        timestamp: Date.now()
    });

    return res.json({ success: true, message: `Dispatched barcode ${clean}` });
});

export default scannerRouter;
