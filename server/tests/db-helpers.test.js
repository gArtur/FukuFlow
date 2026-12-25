const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDatabase, initSchema } = require('../database');
const { reconcileAsset } = require('../db-helpers');

describe('database transaction', () => {
    let db;

    afterEach(() => db.close());

    beforeEach(() => {
        db = openDatabase(':memory:');
        initSchema(db);
    });

    it('commits every write when fn returns', () => {
        db.transaction(() => {
            db.run('INSERT INTO persons (id, name) VALUES (?, ?)', ['p1', 'A']);
            db.run('INSERT INTO persons (id, name) VALUES (?, ?)', ['p2', 'B']);
        });

        const rows = db.all('SELECT id FROM persons ORDER BY id');
        expect(rows.map(r => r.id)).toEqual(['p1', 'p2']);
    });

    it('rejects an async callback before it can perform writes', async () => {
        expect(() => db.transaction(async () => {
            await Promise.resolve();
            db.run("INSERT INTO persons (id, name) VALUES ('late', 'Late write')");
        })).toThrow('synchronous');
        await Promise.resolve();
        expect(db.all('SELECT id FROM persons')).toEqual([]);
    });

    it('rolls back every write and rethrows when fn throws', () => {
        expect(() =>
            db.transaction(() => {
                db.run('INSERT INTO persons (id, name) VALUES (?, ?)', ['p1', 'A']);
                throw new Error('boom');
            })
        ).toThrow('boom');

        const rows = db.all('SELECT id FROM persons');
        expect(rows).toEqual([]);
    });

    it('rolls back when a statement fails (PK violation) and rethrows', () => {
        db.run('INSERT INTO persons (id, name) VALUES (?, ?)', ['dup', 'Existing']);

        expect(() =>
            db.transaction(() => {
                db.run('INSERT INTO persons (id, name) VALUES (?, ?)', ['ok', 'New']);
                // Duplicate primary key → the run rejects, failing the transaction.
                db.run('INSERT INTO persons (id, name) VALUES (?, ?)', ['dup', 'Conflict']);
            })
        ).toThrow();

        // The 'ok' insert must not persist; only the pre-existing row remains.
        const rows = db.all('SELECT id FROM persons ORDER BY id');
        expect(rows.map(r => r.id)).toEqual(['dup']);
    });
});

describe('reconcileAsset', () => {
    let db;

    afterEach(() => db.close());

    beforeEach(() => {
        db = openDatabase(':memory:');
        initSchema(db);

        db.run('INSERT INTO persons (id, name) VALUES (?, ?)', ['p1', 'Owner']);
        // Asset created with deliberately drifted derived columns.
        db.run(
            `INSERT INTO assets (id, name, category, ownerId, purchaseAmount, purchaseDate, currentValue)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            ['a1', 'Drifted', 'stocks', 'p1', 9999, '2024-01-01', 9999]
        );
    });

    function getAsset() {
        return db.get('SELECT currentValue, purchaseAmount FROM assets WHERE id = ?', ['a1']);
    }

    it('re-derives currentValue from the latest snapshot and purchaseAmount from SUM(investmentChange)', () => {
        db.run(
            'INSERT INTO asset_history (assetId, date, value, investmentChange) VALUES (?, ?, ?, ?)',
            ['a1', '2024-02-01', 100, 100]
        );
        db.run(
            'INSERT INTO asset_history (assetId, date, value, investmentChange) VALUES (?, ?, ?, ?)',
            ['a1', '2024-03-01', 250, 50]
        );

        reconcileAsset(db, 'a1');

        const asset = getAsset();
        expect(asset.currentValue).toBe(250);
        expect(asset.purchaseAmount).toBe(150);
    });

    it('breaks ties on the same date by highest id (latest insert wins)', () => {
        db.run(
            'INSERT INTO asset_history (assetId, date, value, investmentChange) VALUES (?, ?, ?, ?)',
            ['a1', '2024-05-01', 100, 0]
        );
        db.run(
            'INSERT INTO asset_history (assetId, date, value, investmentChange) VALUES (?, ?, ?, ?)',
            ['a1', '2024-05-01', 200, 0]
        );

        reconcileAsset(db, 'a1');

        const asset = getAsset();
        expect(asset.currentValue).toBe(200);
    });

    it('zeroes purchaseAmount and leaves currentValue when no snapshots remain', () => {
        reconcileAsset(db, 'a1');

        const asset = getAsset();
        expect(asset.purchaseAmount).toBe(0);
        expect(asset.currentValue).toBe(9999);
    });
});

describe('existing SQLite database', () => {
    it('reopens and upgrades a legacy file without losing Snapshot history', () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fukuflow-db-'));
        const filename = path.join(directory, 'wealth.db');
        let db = openDatabase(filename);
        try {
            db.run('CREATE TABLE persons (id TEXT PRIMARY KEY, name TEXT NOT NULL)');
            db.run(`CREATE TABLE assets (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, ownerId TEXT NOT NULL,
                purchaseAmount REAL NOT NULL, purchaseDate TEXT NOT NULL, currentValue REAL NOT NULL,
                symbol TEXT, FOREIGN KEY (ownerId) REFERENCES persons(id)
            )`);
            db.run(`CREATE TABLE asset_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT, assetId TEXT NOT NULL, date TEXT NOT NULL,
                value REAL NOT NULL, FOREIGN KEY (assetId) REFERENCES assets(id) ON DELETE CASCADE
            )`);
            db.run(`CREATE TABLE auth (
                id INTEGER PRIMARY KEY, passwordHash TEXT NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
            )`);
            db.run("INSERT INTO persons VALUES ('p1', 'Owner')");
            db.run("INSERT INTO assets VALUES ('a1', 'ETF', 'etf', 'p1', 100, '2024-01-01', 120, NULL)");
            db.run("INSERT INTO asset_history (assetId, date, value) VALUES ('a1', '2024-02-01', 120)");
            db.run("INSERT INTO auth VALUES (1, 'hash', '2024-01-01', '2024-01-01')");
            db.close();
            db = openDatabase(filename);

            initSchema(db);
            initSchema(db);
            expect(db.get('SELECT displayOrder FROM persons').displayOrder).toBe(0);
            expect(db.get('SELECT valuationFrequency FROM assets').valuationFrequency).toBe('monthly');
            expect(db.get('SELECT id, date, value, investmentChange, notes FROM asset_history')).toEqual({
                id: 1, date: '2024-02-01', value: 120, investmentChange: 0, notes: null,
            });
            expect(db.get('SELECT passwordHash, tokenVersion FROM auth')).toEqual({ passwordHash: 'hash', tokenVersion: 1 });
        } finally {
            db.close();
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
});
