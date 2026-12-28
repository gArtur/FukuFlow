const express = require('express');
const router = express.Router();
const { randomUUID } = require('node:crypto');
const {
    validateAsset,
    validateAssetUpdate,
    validateSnapshot,
    validateSnapshotBulk,
    validateUuidParam,
} = require('../validation/schemas');
const { insertAsset, createAssetWithValuation, addSnapshots, SnapshotConflict } = require('../db-helpers');
const { completeTransferIds } = require('../transfers');

const ALLOWED_ASSET_UPDATE_FIELDS = Object.freeze(
    new Set(['name', 'category', 'ownerId', 'symbol', 'valuationFrequency'])
);

// GET all assets with history
router.get('/', (req, res) => {
    const db = req.app.locals.db;
    try {
        const rows = db.all(
            `
        SELECT a.id, a.name, a.category, a.ownerId, a.purchaseAmount,
           a.purchaseDate, a.currentValue, a.symbol, a.valuationFrequency,
           h.id as historyId, h.date as historyDate, h.value as historyValue,
           h.investmentChange, h.notes, h.flowKind, h.openingCapital, h.transferId
        FROM assets a
        LEFT JOIN asset_history h ON a.id = h.assetId
        ORDER BY a.id, substr(h.date, 1, 10) ASC, h.id ASC
            `
        );

        const assetsMap = new Map();
        const complete = completeTransferIds(rows.map(row => ({
            assetId: row.id, date: row.historyDate, investmentChange: row.investmentChange,
            flowKind: row.flowKind, transferId: row.transferId,
        })));
        rows.forEach(row => {
            if (!assetsMap.has(row.id)) {
                assetsMap.set(row.id, {
                    id: row.id,
                    name: row.name,
                    category: row.category,
                    ownerId: row.ownerId,
                    purchaseAmount: row.purchaseAmount,
                    purchaseDate: row.purchaseDate,
                    currentValue: row.currentValue,
                    symbol: row.symbol,
                    valuationFrequency: row.valuationFrequency,
                    valueHistory: [],
                });
            }
            if (row.historyId) {
                assetsMap.get(row.id).valueHistory.push({
                    id: row.historyId,
                    date: row.historyDate,
                    value: row.historyValue,
                    investmentChange: row.investmentChange,
                    notes: row.notes,
                    ...(row.flowKind ? { flowKind: row.flowKind } : {}),
                    ...(row.flowKind === 'opening' ? { openingCapital: row.openingCapital } : {}),
                    ...(row.transferId ? { transferId: row.transferId, transferComplete: complete.has(row.transferId) } : {}),
                });
            }
        });

        res.json(Array.from(assetsMap.values()));
    } catch {
        res.status(500).json({ error: 'Failed to fetch assets' });
    }
});

// POST create asset
router.post('/', validateAsset, (req, res) => {
    const db = req.app.locals.db;
    const { initialValuation, ...asset } = req.body;
    const id = asset.id || randomUUID();
    try {
        if (initialValuation) {
            const created = createAssetWithValuation(
                db,
                { ...asset, id, purchaseDate: initialValuation.date },
                initialValuation
            );
            return res.status(201).json(created);
        }
        insertAsset(db, { ...asset, id });
        res.status(201).json({ ...asset, id, valueHistory: [] });
    } catch {
        res.status(500).json({ error: 'Failed to create asset' });
    }
});

// PUT update asset
router.put('/:id', validateUuidParam, validateAssetUpdate, (req, res) => {
    const db = req.app.locals.db;
    const { id } = req.params;
    const updates = req.body;

    const filteredUpdates = {};
    for (const key of Object.keys(updates)) {
        if (ALLOWED_ASSET_UPDATE_FIELDS.has(key)) filteredUpdates[key] = updates[key];
    }

    if (Object.keys(filteredUpdates).length === 0) {
        return res.json({ id, message: 'No valid fields provided for update' });
    }

    const keys = Object.keys(filteredUpdates);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    const values = keys.map(k => filteredUpdates[k]);
    values.push(id);

    try {
        db.run(`UPDATE assets SET ${fields} WHERE id = ?`, values);
        res.json({ id, ...filteredUpdates });
    } catch {
        res.status(500).json({ error: 'Failed to update asset' });
    }
});

// POST add snapshot
router.post('/:id/snapshot', validateUuidParam, validateSnapshot, (req, res) => {
    const db = req.app.locals.db;
    const { id } = req.params;
    const snapshot = { ...req.body, date: req.body.date ?? new Date().toISOString() };

    try {
        if (!addSnapshots(db, id, [snapshot])) {
            return res.status(404).json({ error: 'Asset not found' });
        }

        res.json({ assetId: id, ...snapshot });
    } catch (err) {
        if (err instanceof SnapshotConflict) return res.status(409).json({ error: err.message });
        res.status(500).json({ error: 'Failed to add snapshot' });
    }
});

// POST bulk snapshot import (all-or-nothing)
router.post('/:id/snapshot/bulk', validateUuidParam, validateSnapshotBulk, (req, res) => {
    const db = req.app.locals.db;
    const { id } = req.params;
    const { snapshots } = req.body;

    try {
        if (!addSnapshots(db, id, snapshots)) {
            return res.status(404).json({ error: 'Asset not found' });
        }

        res.json({ assetId: id, inserted: snapshots.length });
    } catch (err) {
        if (err instanceof SnapshotConflict) return res.status(409).json({ error: err.message });
        res.status(500).json({ error: 'Failed to import snapshots' });
    }
});

// DELETE asset
router.delete('/:id', validateUuidParam, (req, res) => {
    const db = req.app.locals.db;
    try {
        db.run('DELETE FROM assets WHERE id = ?', [req.params.id]);
        res.status(204).send();
    } catch {
        res.status(500).json({ error: 'Failed to delete asset' });
    }
});

module.exports = router;
