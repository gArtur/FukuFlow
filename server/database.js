const { DatabaseSync } = require('node:sqlite');

/**
 * A connection owns its SQL execution and transaction lifecycle.
 * Transaction callbacks are synchronous: no request can interleave writes
 * between BEGIN and COMMIT on this single connection.
 */
function openDatabase(filename) {
    const connection = new DatabaseSync(filename, { enableForeignKeyConstraints: true });
    connection.exec('PRAGMA busy_timeout = 5000');
    function transaction(fn) {
        if (fn.constructor.name === 'AsyncFunction') {
            throw new TypeError('Database transaction callbacks must be synchronous');
        }
        connection.exec('BEGIN IMMEDIATE');
        try {
            const result = fn();
            if (result && typeof result.then === 'function') {
                throw new TypeError('Database transaction callbacks must be synchronous');
            }
            connection.exec('COMMIT');
            return result;
        } catch (error) {
            connection.exec('ROLLBACK');
            throw error;
        }
    }

    return {
        run(sql, params = []) {
            const result = connection.prepare(sql).run(...params.map(value => value ?? null));
            return { changes: Number(result.changes), lastID: Number(result.lastInsertRowid) };
        },
        get(sql, params = []) {
            const row = connection.prepare(sql).get(...params.map(value => value ?? null));
            return row && { ...row };
        },
        all(sql, params = []) {
            return connection.prepare(sql).all(...params.map(value => value ?? null)).map(row => ({ ...row }));
        },
        transaction,
        restoreTransaction(fn, hasLegacyReferences) {
            if (!hasLegacyReferences) return transaction(fn);
            // Older versions allowed dangling references. Preserve the records
            // during a deliberate backup restore, then enforce FKs on live writes.
            connection.exec('PRAGMA foreign_keys = OFF');
            try {
                return transaction(fn);
            } finally {
                connection.exec('PRAGMA foreign_keys = ON');
            }
        },
        close() {
            connection.close();
        },
    };
}

function initSchema(database) {
    database.transaction(() => {
        database.run(`CREATE TABLE IF NOT EXISTS persons (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                displayOrder INTEGER DEFAULT 0
            )`);
        database.run(`CREATE TABLE IF NOT EXISTS assets (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                ownerId TEXT NOT NULL,
                purchaseAmount REAL NOT NULL,
                purchaseDate TEXT NOT NULL,
                currentValue REAL NOT NULL,
                symbol TEXT,
                valuationFrequency TEXT NOT NULL DEFAULT 'monthly',
                FOREIGN KEY (ownerId) REFERENCES persons(id)
            )`);
        database.run(`CREATE TABLE IF NOT EXISTS asset_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                assetId TEXT NOT NULL,
                date TEXT NOT NULL,
                value REAL NOT NULL,
                investmentChange REAL DEFAULT 0,
                notes TEXT,
                flowKind TEXT,
                openingCapital REAL,
                transferId TEXT,
                requestId TEXT,
                FOREIGN KEY (assetId) REFERENCES assets(id) ON DELETE CASCADE
            )`);
        database.run(`CREATE TABLE IF NOT EXISTS categories (
                id TEXT PRIMARY KEY,
                key TEXT NOT NULL UNIQUE,
                label TEXT NOT NULL,
                color TEXT NOT NULL,
                isDefault INTEGER DEFAULT 0
            )`);
        database.run(`CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )`);
        database.run(`CREATE TABLE IF NOT EXISTS auth (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                passwordHash TEXT NOT NULL,
                tokenVersion INTEGER DEFAULT 1,
                createdAt TEXT NOT NULL,
                updatedAt TEXT NOT NULL
            )`);

        const migrations = [
            ['assets', 'valuationFrequency', "TEXT NOT NULL DEFAULT 'monthly'"],
            ['asset_history', 'investmentChange', 'REAL DEFAULT 0'],
            ['asset_history', 'notes', 'TEXT'],
            ['asset_history', 'flowKind', 'TEXT'],
            ['asset_history', 'openingCapital', 'REAL'],
            ['asset_history', 'transferId', 'TEXT'],
            ['asset_history', 'requestId', 'TEXT'],
            ['persons', 'displayOrder', 'INTEGER DEFAULT 0'],
            ['auth', 'tokenVersion', 'INTEGER DEFAULT 1'],
        ];
        for (const [table, column, definition] of migrations) {
            if (!database.all(`PRAGMA table_info(${table})`).some(entry => entry.name === column)) {
                database.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
            }
        }
    });
}

module.exports = { openDatabase, initSchema };
