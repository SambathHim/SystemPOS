export const DEFAULT_PRODUCTS = [
    {
        customId: 'prod_1',
        name: 'Coca Cola Original 330ml',
        category: 'Beverages',
        price: 1.25,
        cost: 0.70,
        stock: 48,
        barcode: '8850024101124',
        image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_2',
        name: 'Red Bull Energy Drink 250ml',
        category: 'Beverages',
        price: 2.00,
        cost: 1.20,
        stock: 24,
        barcode: '9002490100070',
        image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_3',
        name: 'Mineral Water 500ml',
        category: 'Beverages',
        price: 0.60,
        cost: 0.25,
        stock: 80,
        barcode: '8850024900109',
        image: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_4',
        name: 'Lay\'s Classic Potato Chips',
        category: 'Snacks',
        price: 1.75,
        cost: 0.95,
        stock: 32,
        barcode: '028400043816',
        image: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_5',
        name: 'Oreo Chocolate Sandwich Cookies',
        category: 'Snacks',
        price: 1.50,
        cost: 0.85,
        stock: 40,
        barcode: '044000032029',
        image: 'https://images.unsplash.com/photo-1582293041079-7814c2f12063?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_6',
        name: 'KitKat 4-Finger Milk Chocolate',
        category: 'Snacks',
        price: 1.20,
        cost: 0.65,
        stock: 18,
        barcode: '7613035889378',
        image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_7',
        name: 'Fresh Whole Milk 1L',
        category: 'Dairy',
        price: 2.50,
        cost: 1.80,
        stock: 15,
        barcode: '9300601245678',
        image: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_8',
        name: 'Greek Yogurt Vanilla 150g',
        category: 'Dairy',
        price: 1.80,
        cost: 1.10,
        stock: 20,
        barcode: '8934567890123',
        image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_9',
        name: 'Instant Ramen Noodles Spicy',
        category: 'Pantry',
        price: 0.90,
        cost: 0.45,
        stock: 65,
        barcode: '8801043003018',
        image: 'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_10',
        name: 'Fresh Toast White Bread',
        category: 'Bakery',
        price: 1.95,
        cost: 1.10,
        stock: 12,
        barcode: '8851023405678',
        image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_11',
        name: 'Fresh Red Gala Apples (1kg)',
        category: 'Fresh',
        price: 3.50,
        cost: 2.20,
        stock: 16,
        barcode: '2001234567890',
        image: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=300&auto=format&fit=crop&q=80'
    },
    {
        customId: 'prod_12',
        name: 'Toothpaste Fresh Mint 120g',
        category: 'Personal Care',
        price: 2.20,
        cost: 1.30,
        stock: 25,
        barcode: '8850006324510',
        image: 'https://images.unsplash.com/photo-1559671089-63c65e8a5b1c?w=300&auto=format&fit=crop&q=80'
    }
];

export const DEFAULT_SETTINGS = {
    storeName: 'City Express Mart',
    branch: 'Main City Branch #01',
    address: '123 Boulevard Avenue, Downtown',
    phone: '+1 (555) 234-5678',
    currency: '$',
    taxRate: 7,
    cashierName: 'Cashier 01',
    receiptFooter: 'Thank you for shopping at City Express Mart!\nPlease retain this receipt for return within 3 days.',
    incomePin: '',
    merchantPin: '1234',
    activeRole: 'merchant',
    khqrBakongAccount: '',
    khqrBakongAccountKhr: '',
    khqrMerchantName: '',
    khqrMerchantCity: 'Phnom Penh',
    khqrBank: 'BAKONG',
    khrExchangeRate: 4100,
    defaultPaymentCurrency: 'USD'
};
