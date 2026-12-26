const express = require('express');
const router = express.Router();
const { validateBackupRestore } = require('../validation/schemas');
const { insertAsset, reconcileAsset, validateMetadata, assertOpeningFirst, SnapshotConflict } = require('../db-helpers');

// GET backup
router.get('/', (req, res) => {
    const db = req.app.locals.db;
    try {
        res.json(db.transaction(() => ({
            persons: db.all('SELECT * FROM persons'),
            assets: db.all('SELECT * FROM assets'),
            history: db.all('SELECT * FROM asset_history'),
            categories: db.all('SELECT * FROM categories'),
            settings: db.all('SELECT * FROM settings'),
        })));
    } catch {
        res.status(500).json({ error: 'Failed to create backup' });
    }
});

// POST restore - replaces all data atomically. Insert order (persons →
// categories → settings → assets → history) respects the foreign keys.
router.post('/restore', validateBackupRestore, (req, res) => {
    const db = req.app.locals.db;
    const backup = req.body;
    const ownerIds = new Set(backup.persons.map(person => person.id));
    const assetIds = new Set(backup.assets.map(asset => asset.id));
    const hasLegacyReferences = backup.assets.some(asset => !ownerIds.has(asset.ownerId))
        || backup.history.some(snapshot => !assetIds.has(snapshot.assetId));

    try {
        db.restoreTransaction(() => {
            db.run('DELETE FROM asset_history');
            db.run('DELETE FROM assets');
            db.run('DELETE FROM persons');
            db.run('DELETE FROM categories');
            db.run('DELETE FROM settings');

            for (const p of backup.persons) {
                db.run('INSERT INTO persons (id, name, displayOrder) VALUES (?, ?, ?)', [p.id, p.name, p.displayOrder ?? 0]);
            }

            for (const c of backup.categories) {
                db.run(
                    'INSERT INTO categories (id, key, label, color, isDefault) VALUES (?, ?, ?, ?, ?)',
                    [c.id, c.key, c.label, c.color, c.isDefault ?? 0]
                );
            }

            if (backup.settings) {
                for (const s of backup.settings) {
                    db.run('INSERT INTO settings (key, value) VALUES (?, ?)', [s.key, s.value]);
                }
            }

            for (const a of backup.assets) {
                insertAsset(db, a);
            }

            for (const h of backup.history) {
                validateMetadata(h);
                db.run(
                    `INSERT INTO asset_history (id, assetId, date, value, investmentChange, notes, flowKind, openingCapital, transferId, requestId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [h.id, h.assetId, h.date, h.value, h.investmentChange, h.notes, h.flowKind, h.openingCapital, h.transferId, h.requestId]
                );
            }
            for (const asset of backup.assets) {
                assertOpeningFirst(db, asset.id);
                reconcileAsset(db, asset.id);
            }
        }, hasLegacyReferences);
        res.status(200).json({ message: 'Restore successful' });
    } catch (error) {
        if (error instanceof SnapshotConflict) return res.status(409).json({ error: error.message });
        console.error('Restore failed:', error);
        res.status(500).json({ error: 'Restore failed' });
    }
});

module.exports = router;
