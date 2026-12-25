const path = require('path');
const fs = require('fs');
const { randomUUID } = require('node:crypto');
const { reconcileAsset } = require('./db-helpers');
const { openDatabase, initSchema } = require('./database');

// Determine database path based on environment
let dbPath;
const appName = 'FukuFlow';

if (process.env.DATABASE_PATH) {
    dbPath = path.resolve(__dirname, process.env.DATABASE_PATH);
} else if (process.env.APPDATA) {
    // Windows
    const appDataDir = path.join(process.env.APPDATA, appName);
    dbPath = path.join(appDataDir, 'wealth.db');
} else {
    // Fallback for dev or non-Windows (though the request is Windows specific)
    dbPath = path.resolve(__dirname, 'db', 'wealth.db');
}

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
console.log('Database path:', dbPath);
const db = openDatabase(dbPath);

function seedCategories() {
    const defaultCategories = [
        { key: 'stocks', label: 'Stocks', color: '#6C5CE7' },
        { key: 'etf', label: 'ETFs', color: '#00D9A5' },
        { key: 'crypto', label: 'Crypto', color: '#FDCB6E' },
        { key: 'real_estate', label: 'Real Estate', color: '#E17055' },
        { key: 'bonds', label: 'Bonds', color: '#74B9FF' },
        { key: 'cash', label: 'Cash', color: '#55EFC4' },
        { key: 'other', label: 'Other', color: '#A29BFE' }
    ];

    if (db.get('SELECT count(*) as count FROM categories').count === 0) {
        for (const category of defaultCategories) {
            db.run('INSERT INTO categories (id, key, label, color, isDefault) VALUES (?, ?, ?, ?, 1)',
                [randomUUID(), category.key, category.label, category.color]);
        }
    }
}

function initializeDb() {
    initSchema(db);
    db.transaction(() => {
        seedCategories();
        db.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('currency', 'USD')");
        for (const asset of db.all('SELECT id FROM assets')) {
            reconcileAsset(db, asset.id);
        }
    });
}

module.exports = { db, initializeDb };
