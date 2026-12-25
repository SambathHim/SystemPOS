import test from 'node:test';
import assert from 'node:assert/strict';
import {
    calculateCRC16,
    formatTLV,
    generateBakongKHQRPayload,
    generateQRCodeSVG
} from '../src/utils/khqrGenerator.js';

test('formatTLV formats tag, zero-padded length, and value', () => {
    assert.equal(formatTLV('00', '01'), '000201');
    assert.equal(formatTLV('58', 'KH'), '5802KH');
    assert.equal(formatTLV('53', '840'), '5303840');
});

test('calculateCRC16 produces valid 4-character CCITT checksum', () => {
    const sampleWithoutCrc = '00020101021130510016abaakhppxxx@abaa01151261127182555700208ABA Bank5204651353031165802KH5921H.SITHROTTANAKSAMBATH6010PHNOM PENH624268380010PAYWAY@ABA0107214448802090326956346304';
    assert.equal(calculateCRC16(sampleWithoutCrc), 'B3DC');
});

test('generateBakongKHQRPayload builds Tag 29 dynamic USD KHQR with valid CRC', () => {
    const result = generateBakongKHQRPayload({
        bakongAccount: 'test_store@bakong',
        merchantName: 'SystemPOS Mart',
        merchantCity: 'Phnom Penh',
        acquiringBank: 'BAKONG',
        amount: 12.5,
        currency: 'USD',
        orderId: 'ORD-1001'
    });

    assert.ok(result.qr.startsWith('000201010212'), 'Must be Dynamic KHQR (010212)');
    assert.ok(result.qr.includes('test_store@bakong'), 'Must include Bakong ID');
    assert.ok(result.qr.includes('5303840'), 'Must encode USD currency 840');
    assert.ok(result.qr.includes('540512.50'), 'Must encode exact amount 12.50');
    assert.equal(result.md5.length, 32);

    const bodyForCrc = result.qr.slice(0, -4);
    const actualCrc = result.qr.slice(-4);
    assert.equal(calculateCRC16(bodyForCrc), actualCrc);
});

test('generateBakongKHQRPayload builds Tag 30 dynamic KHR KHQR for 15-digit ABA Merchant ID', () => {
    const result = generateBakongKHQRPayload({
        bakongAccount: '126112718255570',
        merchantName: 'H.SITHROTTANAKSAMBATH',
        merchantCity: 'PHNOM PENH',
        acquiringBank: 'ABA',
        amount: 4100,
        currency: 'KHR',
        orderId: 'ORD-2002'
    });

    assert.ok(result.qr.startsWith('000201010212'), 'Must be Dynamic KHQR');
    assert.ok(result.qr.includes('30510016abaakhppxxx@abaa01151261127182555700208ABA Bank'));
    assert.ok(result.qr.includes('5303116'), 'Must encode KHR currency 116');
    assert.ok(result.qr.includes('54044100'), 'Must encode integer KHR amount');

    const bodyForCrc = result.qr.slice(0, -4);
    const actualCrc = result.qr.slice(-4);
    assert.equal(calculateCRC16(bodyForCrc), actualCrc);
});

test('generateQRCodeSVG renders valid SVG and PNG data URI', async () => {
    const svg = await generateQRCodeSVG('00020101021229300016test@bakong53038405802KH6304ABCD');
    assert.ok(svg.svg.includes('<svg'));
    assert.ok(svg.dataUri.startsWith('data:image/png;base64,'));
});
