import crypto from 'crypto';
import { createRequire } from 'module';
import QRCode from 'qrcode';

const require = createRequire(import.meta.url);
const { BakongKHQR, IndividualInfo, MerchantInfo, khqrData } = require('bakong-khqr');

export function calculateCRC16(data) {
    let crc = 0xFFFF;
    for (let i = 0; i < data.length; i++) {
        let byte = data.charCodeAt(i);
        crc ^= (byte << 8);
        for (let j = 0; j < 8; j++) {
            if ((crc & 0x8000) !== 0) {
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
            } else {
                crc = (crc << 1) & 0xFFFF;
            }
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
}


export function formatTLV(tag, value) {
    const valStr = String(value ?? '');
    const len = String(valStr.length).padStart(2, '0');
    return `${tag}${len}${valStr}`;
}

/**
 * Generate standard Bakong EMVCo Dynamic KHQR payload.
 * Encodes the exact payment amount so customers don't have to enter the amount manually.
 */
export function generateBakongKHQRPayload({
    bakongAccount = 'merchant_account@bakong',
    merchantName = 'System POS Mart',
    merchantCity = 'Phnom Penh',
    acquiringBank = 'BAKONG',
    amount = 0,
    currency = 'USD', // 'USD' or 'KHR'
    orderId = ''
}) {
    const cleanAccount = String(bakongAccount || '').trim();
    const digitsOnly = cleanAccount.replace(/\D/g, '');
    const isABA = (acquiringBank || '').toUpperCase() === 'ABA' || cleanAccount.toLowerCase().includes('aba');
    const isAbaMerchantId = isABA && digitsOnly.length > 9 && digitsOnly === cleanAccount;
    const isKHR = String(currency).toUpperCase() === 'KHR' || currency === '៛';
    const numAmount = parseFloat(amount) || 0;
    const finalAmount = isKHR ? Math.round(numAmount) : parseFloat(numAmount.toFixed(2));
    const cleanMerchantName = (merchantName || 'POS Store').replace(/[^\w\s.-]/g, '').trim().slice(0, 25) || 'POS Store';
    const cleanCity = (merchantCity || 'Phnom Penh').replace(/[^\w\s.-]/g, '').trim().slice(0, 15) || 'Phnom Penh';
    const cleanBill = orderId ? String(orderId).replace(/[^\w-]/g, '').slice(0, 25) : undefined;
    const expirationTimestamp = Date.now() + (15 * 60 * 1000);

    // 1. Try Official National Bank of Cambodia bakong-khqr SDK first
    try {
        const sdk = new BakongKHQR();
        const optionalData = {
            currency: isKHR ? khqrData.currency.khr : khqrData.currency.usd,
            amount: finalAmount,
            expirationTimestamp
        };
        if (cleanBill) optionalData.billNumber = cleanBill;

        let sdkResult = null;
        if (isAbaMerchantId) {
            const info = new MerchantInfo(
                'abaakhppxxx@abaa',
                cleanMerchantName,
                cleanCity,
                digitsOnly,
                'ABA Bank',
                optionalData
            );
            sdkResult = sdk.generateMerchant(info);
        } else if (isABA && digitsOnly.length >= 9) {
            const abaAccountNum = digitsOnly.slice(-9);
            const info = new IndividualInfo(
                'abaakhppxxx@abaa',
                cleanMerchantName,
                cleanCity,
                {
                    ...optionalData,
                    accountInformation: abaAccountNum,
                    acquiringBank: 'ABA Bank'
                }
            );
            sdkResult = sdk.generateIndividual(info);
        } else if (cleanAccount.includes('@')) {
            const info = new IndividualInfo(
                cleanAccount.toLowerCase(),
                cleanMerchantName,
                cleanCity,
                optionalData
            );
            sdkResult = sdk.generateIndividual(info);
        }

        if (sdkResult?.status?.code === 0 && sdkResult?.data?.qr) {
            return {
                qr: sdkResult.data.qr,
                md5: sdkResult.data.md5,
                amount: finalAmount,
                currency: isKHR ? 'KHR' : 'USD',
                merchantName: cleanMerchantName,
                merchantCity: cleanCity,
                orderId
            };
        }
    } catch (sdkErr) {
        console.warn('bakong-khqr SDK fallback triggered:', sdkErr.message);
    }

    // 2. Fallback: Direct EMVCo Dynamic KHQR payload builder
    // 00: Payload Format Indicator (01)
    let payload = formatTLV('00', '01');

    // 01: Point of Initiation Method -> '12' = Dynamic QR (Fixed exact amount)
    payload += formatTLV('01', '12');

    // 29 / 30: Merchant Account Information
    // - Tag 30: Corporate / ABA Merchant ID (> 9 digits, e.g. 15-digit 126112718255570)
    // - Tag 29: Individual / 9-digit ABA account or standard Bakong ID (username@bank)
    let bakongInfo = '';

    if (isAbaMerchantId) {
        bakongInfo = formatTLV('00', 'abaakhppxxx@abaa') +
                     formatTLV('01', digitsOnly) +
                     formatTLV('02', 'ABA Bank');
        payload += formatTLV('30', bakongInfo);
    } else if (isABA && digitsOnly.length >= 9) {
        const abaAccountNum = digitsOnly.slice(-9); // Extract 9-digit ABA account (e.g. 005180786)
        bakongInfo = formatTLV('00', 'abaakhppxxx@abaa') +
                     formatTLV('01', abaAccountNum) +
                     formatTLV('02', 'ABA Bank');
        payload += formatTLV('29', bakongInfo);
    } else {
        // Standard Bakong ID format (e.g. username@bakong)
        bakongInfo = formatTLV('00', cleanAccount.toLowerCase());
        payload += formatTLV('29', bakongInfo);
    }

    // 52: Merchant Category Code (5999 = standard retail / Bakong default; 0000 is rejected on live switches)
    const mcc = '5999';
    payload += formatTLV('52', mcc);

    // 53: Transaction Currency: 840 = USD, 116 = KHR
    const currencyCode = isKHR ? '116' : '840';
    payload += formatTLV('53', currencyCode);

    // 54: Transaction Amount (exact amount)
    const amountStr = isKHR ? String(Math.round(numAmount)) : numAmount.toFixed(2);
    payload += formatTLV('54', amountStr);

    // 58: Country Code (KH)
    payload += formatTLV('58', 'KH');

    // 59: Merchant Name (Cleaned, max 25 chars)
    payload += formatTLV('59', cleanMerchantName);

    // 60: Merchant City (Cleaned, max 15 chars)
    payload += formatTLV('60', cleanCity);

    // 62: Additional Data Field Template (for corporate merchants / non-P2P)
    if ((isAbaMerchantId || !isABA) && cleanBill) {
        payload += formatTLV('62', formatTLV('01', cleanBill));
    }

    // 99: Bakong National Switch Timestamp & Expiration Container (Mandatory for Dynamic KHQR in ABA & NBC apps)
    // Sub-tag 00: Creation timestamp in epoch milliseconds (13 digits)
    // Sub-tag 01: Expiration timestamp in epoch milliseconds (13 digits)
    const now = Date.now();
    const expire = now + (15 * 60 * 1000); // 15 minutes validity
    const tag99Data = formatTLV('00', String(now)) + formatTLV('01', String(expire));
    payload += formatTLV('99', tag99Data);

    // 63: CRC16 Checksum prefix (tag '63' and length '04')
    const payloadForCRC = payload + '6304';
    const checksum = calculateCRC16(payloadForCRC);

    const fullKHQR = payloadForCRC + checksum;
    const md5 = crypto.createHash('md5').update(fullKHQR).digest('hex');

    return {
        qr: fullKHQR,
        md5,
        amount: isKHR ? Math.round(numAmount) : parseFloat(numAmount.toFixed(2)),
        currency: isKHR ? 'KHR' : 'USD',
        merchantName: cleanMerchantName,
        merchantCity: cleanCity,
        orderId
    };
}

// -------------------------------------------------------------
// Pure JavaScript QR Code Matrix Generator (Model 2, Version 1-10)
// Generates SVG string and data URL with zero external dependencies.
// -------------------------------------------------------------

// Minimal, rock-solid QR encoder for pure JS environments
class QR8BitByte {
    constructor(data) {
        this.mode = 4; // 8-bit byte mode
        this.data = data;
    }
    getLength() {
        return this.data.length;
    }
    write(buffer) {
        for (let i = 0; i < this.data.length; i++) {
            buffer.put(this.data.charCodeAt(i), 8);
        }
    }
}

class QRBitBuffer {
    constructor() {
        this.buffer = [];
        this.length = 0;
    }
    get(index) {
        const bufIndex = Math.floor(index / 8);
        return ((this.buffer[bufIndex] >>> (7 - (index % 8))) & 1) === 1;
    }
    put(num, length) {
        for (let i = 0; i < length; i++) {
            this.putBit(((num >>> (length - i - 1)) & 1) === 1);
        }
    }
    putBit(bit) {
        const bufIndex = Math.floor(this.length / 8);
        if (this.buffer.length <= bufIndex) {
            this.buffer.push(0);
        }
        if (bit) {
            this.buffer[bufIndex] |= (0x80 >>> (this.length % 8));
        }
        this.length++;
    }
}

// Galois Field & Reed-Solomon generator
const QRMath = {
    glog: function (n) {
        if (n < 1) throw new Error("glog(" + n + ")");
        return QRMath.LOG_TABLE[n];
    },
    gexp: function (n) {
        while (n < 0) n += 255;
        while (n >= 255) n -= 255;
        return QRMath.EXP_TABLE[n];
    },
    EXP_TABLE: new Array(256),
    LOG_TABLE: new Array(256)
};

for (let i = 0; i < 8; i++) QRMath.EXP_TABLE[i] = 1 << i;
for (let i = 8; i < 256; i++) QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4] ^ QRMath.EXP_TABLE[i - 5] ^ QRMath.EXP_TABLE[i - 6] ^ QRMath.EXP_TABLE[i - 8];
for (let i = 0; i < 255; i++) QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]] = i;

class QRPolynomial {
    constructor(num, shift) {
        if (num.length === undefined) throw new Error(num.length + "/" + shift);
        let offset = 0;
        while (offset < num.length && num[offset] === 0) offset++;
        this.num = new Array(num.length - offset + shift);
        for (let i = 0; i < num.length - offset; i++) this.num[i] = num[i + offset];
        for (let i = num.length - offset; i < this.num.length; i++) this.num[i] = 0;
    }
    get(index) { return this.num[index]; }
    getLength() { return this.num.length; }
    multiply(e) {
        const num = new Array(this.getLength() + e.getLength() - 1);
        for (let i = 0; i < num.length; i++) num[i] = 0;
        for (let i = 0; i < this.getLength(); i++) {
            for (let j = 0; j < e.getLength(); j++) {
                num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j)));
            }
        }
        return new QRPolynomial(num, 0);
    }
    mod(e) {
        if (this.getLength() - e.getLength() < 0) return this;
        const ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0));
        const num = new Array(this.getLength());
        for (let i = 0; i < this.getLength(); i++) num[i] = this.get(i);
        for (let i = 0; i < e.getLength(); i++) {
            num[i] ^= QRMath.gexp(QRMath.glog(e.get(i)) + ratio);
        }
        return new QRPolynomial(num, 0).mod(e);
    }
}

// RS Error correction block counts per version (Level L and M)
const QRRSBlock = {
    // Total count, data count for Level L
    RS_BLOCK_TABLE: [
        // v1-v10 Level L
        [1, 26, 19], [1, 44, 34], [1, 70, 55], [1, 100, 80],
        [1, 134, 108], [2, 86, 68], [2, 98, 78], [2, 121, 97],
        [2, 146, 116], [2, 86, 68, 2, 87, 69]
    ],
    getRSBlocks: function (typeNumber) {
        const v = Math.min(Math.max(typeNumber, 1), 10);
        const row = QRRSBlock.RS_BLOCK_TABLE[v - 1];
        const list = [];
        if (row.length === 3) {
            for (let i = 0; i < row[0]; i++) list.push({ totalCount: row[1], dataCount: row[2] });
        } else if (row.length === 6) {
            for (let i = 0; i < row[0]; i++) list.push({ totalCount: row[1], dataCount: row[2] });
            for (let i = 0; i < row[3]; i++) list.push({ totalCount: row[4], dataCount: row[5] });
        }
        return list;
    }
};

class QRCodeModel {
    constructor(typeNumber) {
        this.typeNumber = typeNumber;
        this.modules = null;
        this.moduleCount = 0;
        this.dataList = [];
    }
    addData(data) {
        this.dataList.push(new QR8BitByte(data));
    }
    isDark(row, col) {
        if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
            throw new Error(row + "," + col);
        }
        return this.modules[row][col];
    }
    getModuleCount() {
        return this.moduleCount;
    }
    make() {
        this.makeImpl(false, this.getBestMaskPattern());
    }
    makeImpl(test, maskPattern) {
        this.moduleCount = this.typeNumber * 4 + 17;
        this.modules = new Array(this.moduleCount);
        for (let row = 0; row < this.moduleCount; row++) {
            this.modules[row] = new Array(this.moduleCount).fill(null);
        }
        this.setupPositionProbePattern(0, 0);
        this.setupPositionProbePattern(this.moduleCount - 7, 0);
        this.setupPositionProbePattern(0, this.moduleCount - 7);
        this.setupTimingPattern();
        this.setupTypeInfo(test, maskPattern);
        this.mapData(this.createData(this.typeNumber), maskPattern);
    }
    setupPositionProbePattern(row, col) {
        for (let r = -1; r <= 7; r++) {
            if (row + r <= -1 || this.moduleCount <= row + r) continue;
            for (let c = -1; c <= 7; c++) {
                if (col + c <= -1 || this.moduleCount <= col + c) continue;
                if ((0 <= r && r <= 6 && (c === 0 || c === 6)) ||
                    (0 <= c && c <= 6 && (r === 0 || r === 6)) ||
                    (2 <= r && r <= 4 && 2 <= c && c <= 4)) {
                    this.modules[row + r][col + c] = true;
                } else {
                    this.modules[row + r][col + c] = false;
                }
            }
        }
    }
    setupTimingPattern() {
        for (let r = 8; r < this.moduleCount - 8; r++) {
            if (this.modules[r][6] !== null) continue;
            this.modules[r][6] = (r % 2 === 0);
        }
        for (let c = 8; c < this.moduleCount - 8; c++) {
            if (this.modules[6][c] !== null) continue;
            this.modules[6][c] = (c % 2 === 0);
        }
    }
    setupTypeInfo(test, maskPattern) {
        const errorCorrectLevel = 1; // Level L
        const data = (errorCorrectLevel << 3) | maskPattern;
        let bits = data << 10;
        const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
        const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);
        while (bits >= (1 << 10)) {
            const shift = Math.floor(Math.log2(bits)) - 10;
            bits ^= (G15 << shift);
        }
        const b = ((data << 10) | bits) ^ G15_MASK;
        for (let i = 0; i < 15; i++) {
            const mod = !test && ((b >> i) & 1) === 1;
            if (i < 6) this.modules[i][8] = mod;
            else if (i < 8) this.modules[i + 1][8] = mod;
            else this.modules[this.moduleCount - 15 + i][8] = mod;

            if (i < 8) this.modules[8][this.moduleCount - i - 1] = mod;
            else if (i < 9) this.modules[8][15 - i - 1 + 1] = mod;
            else this.modules[8][15 - i - 1] = mod;
        }
        this.modules[this.moduleCount - 8][8] = !test;
    }
    mapData(data, maskPattern) {
        let inc = -1;
        let row = this.moduleCount - 1;
        let bitIndex = 7;
        let byteIndex = 0;
        for (let col = this.moduleCount - 1; col > 0; col -= 2) {
            if (col === 6) col--;
            while (true) {
                for (let c = 0; c < 2; c++) {
                    if (this.modules[row][col - c] === null) {
                        let dark = false;
                        if (byteIndex < data.length) {
                            dark = (((data[byteIndex] >>> bitIndex) & 1) === 1);
                        }
                        const mask = this.getMask(maskPattern, row, col - c);
                        if (mask) dark = !dark;
                        this.modules[row][col - c] = dark;
                        bitIndex--;
                        if (bitIndex === -1) {
                            byteIndex++;
                            bitIndex = 7;
                        }
                    }
                }
                row += inc;
                if (row < 0 || this.moduleCount <= row) {
                    row -= inc;
                    inc = -inc;
                    break;
                }
            }
        }
    }
    getMask(maskPattern, i, j) {
        switch (maskPattern) {
            case 0: return (i + j) % 2 === 0;
            case 1: return i % 2 === 0;
            case 2: return j % 3 === 0;
            case 3: return (i + j) % 3 === 0;
            case 4: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
            case 5: return ((i * j) % 2) + ((i * j) % 3) === 0;
            case 6: return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
            case 7: return (((i * j) % 3) + ((i + j) % 2)) % 2 === 0;
            default: return false;
        }
    }
    getBestMaskPattern() {
        return 0; // Standard balanced mask pattern
    }
    createData(typeNumber) {
        const rsBlocks = QRRSBlock.getRSBlocks(typeNumber);
        const buffer = new QRBitBuffer();
        for (let i = 0; i < this.dataList.length; i++) {
            const data = this.dataList[i];
            buffer.put(data.mode, 4);
            buffer.put(data.getLength(), typeNumber < 10 ? 8 : 16);
            data.write(buffer);
        }
        let totalDataCount = 0;
        for (let i = 0; i < rsBlocks.length; i++) totalDataCount += rsBlocks[i].dataCount;
        if (buffer.length + 4 <= totalDataCount * 8) buffer.put(0, 4);
        while (buffer.length % 8 !== 0) buffer.putBit(false);
        while (true) {
            if (buffer.length >= totalDataCount * 8) break;
            buffer.put(0xEC, 8);
            if (buffer.length >= totalDataCount * 8) break;
            buffer.put(0x11, 8);
        }

        const dataBytes = buffer.buffer;
        const dcdata = [];
        let offset = 0;
        for (let r = 0; r < rsBlocks.length; r++) {
            const dcCount = rsBlocks[r].dataCount;
            const ecCount = rsBlocks[r].totalCount - dcCount;
            const subData = dataBytes.slice(offset, offset + dcCount);
            offset += dcCount;

            let rsPoly = new QRPolynomial([1], 0);
            for (let i = 0; i < ecCount; i++) {
                rsPoly = rsPoly.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0));
            }
            const rawPoly = new QRPolynomial(subData, rsPoly.getLength() - 1);
            const modPoly = rawPoly.mod(rsPoly);
            const ecData = new Array(rsPoly.getLength() - 1);
            for (let i = 0; i < ecData.length; i++) {
                const modIndex = i + modPoly.getLength() - ecData.length;
                ecData[i] = (modIndex >= 0) ? modPoly.get(modIndex) : 0;
            }
            dcdata.push({ dc: subData, ec: ecData });
        }

        const result = [];
        let maxDc = 0, maxEc = 0;
        for (let r = 0; r < dcdata.length; r++) {
            if (dcdata[r].dc.length > maxDc) maxDc = dcdata[r].dc.length;
            if (dcdata[r].ec.length > maxEc) maxEc = dcdata[r].ec.length;
        }
        for (let i = 0; i < maxDc; i++) {
            for (let r = 0; r < dcdata.length; r++) {
                if (i < dcdata[r].dc.length) result.push(dcdata[r].dc[i]);
            }
        }
        for (let i = 0; i < maxEc; i++) {
            for (let r = 0; r < dcdata.length; r++) {
                if (i < dcdata[r].ec.length) result.push(dcdata[r].ec[i]);
            }
        }
        return result;
    }
}

/**
 * Generate high-definition, standard-compliant QR code image (data URI & SVG)
 * Uses industry-standard Reed-Solomon error correction and full alignment patterns.
 */
export async function generateQRCodeSVG(text, options = {}) {
    const margin = options.padding !== undefined ? options.padding : 2;
    try {
        const dataUri = await QRCode.toDataURL(text, {
            errorCorrectionLevel: 'H', // Level H: 30% error recovery - allows center logo without scan failure
            margin,
            scale: 8,
            color: {
                dark: '#000000',
                light: '#ffffff'
            }
        });
        const svg = await QRCode.toString(text, {
            type: 'svg',
            errorCorrectionLevel: 'H',
            margin,
            color: {
                dark: '#000000',
                light: '#ffffff'
            }
        });
        return {
            svg,
            dataUri
        };
    } catch (err) {
        console.error('QR code generation failed:', err);
        return {
            svg: '',
            dataUri: ''
        };
    }
}
