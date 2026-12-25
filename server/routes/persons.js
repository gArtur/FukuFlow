const express = require('express');
const router = express.Router();
const { randomUUID } = require('node:crypto');
const { validatePerson, validatePersonUpdate, validatePersonReorder, validateUuidParam } = require('../validation/schemas');

// GET all persons
router.get('/', (req, res) => {
    const db = req.app.locals.db;
    try {
        res.json(db.all('SELECT * FROM persons ORDER BY displayOrder ASC'));
    } catch {
        res.status(500).json({ error: 'Failed to fetch persons' });
    }
});

// POST create person
router.post('/', validatePerson, (req, res) => {
    const db = req.app.locals.db;
    const { id, name } = req.body;
    const personId = id || randomUUID();

    try {
        const nextOrder = db.transaction(() => {
            const row = db.get('SELECT MAX(displayOrder) as maxOrder FROM persons');
            const order = row.maxOrder === null ? 0 : row.maxOrder + 1;
            db.run('INSERT INTO persons (id, name, displayOrder) VALUES (?, ?, ?)', [personId, name, order]);
            return order;
        });
        res.status(201).json({ id: personId, name, displayOrder: nextOrder });
    } catch {
        res.status(500).json({ error: 'Failed to create person' });
    }
});

// PUT reorder persons
router.put('/reorder', validatePersonReorder, (req, res) => {
    const db = req.app.locals.db;
    const { ids } = req.body;

    try {
        db.transaction(() => {
            for (let index = 0; index < ids.length; index++) {
                db.run('UPDATE persons SET displayOrder = ? WHERE id = ?', [index, ids[index]]);
            }
        });
        res.json({ message: 'Reorder successful', ids });
    } catch (err) {
        res.status(500).json({ error: 'Failed to reorder persons' });
    }
});

// PUT update person
router.put('/:id', validateUuidParam, validatePersonUpdate, (req, res) => {
    const db = req.app.locals.db;
    const { id } = req.params;
    const { name, displayOrder } = req.body;

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (displayOrder !== undefined) updates.displayOrder = displayOrder;
    const fields = Object.keys(updates);
    if (!fields.length) return res.status(400).json({ error: 'No valid fields to update' });
    try {
        db.run(`UPDATE persons SET ${fields.map(field => field + ' = ?').join(', ')} WHERE id = ?`, [...Object.values(updates), id]);
        res.json({ id, ...updates });
    } catch {
        res.status(500).json({ error: 'Failed to update person' });
    }
});

// DELETE person (cascades to assets and history)
router.delete('/:id', validateUuidParam, (req, res) => {
    const db = req.app.locals.db;
    const { id } = req.params;

    try {
        db.transaction(() => {
            const assets = db.all('SELECT id FROM assets WHERE ownerId = ?', [id]);
            const assetIds = assets.map(a => a.id);

            if (assetIds.length > 0) {
                const placeholders = assetIds.map(() => '?').join(',');
                db.run(`DELETE FROM asset_history WHERE assetId IN (${placeholders})`, assetIds);
                db.run(`DELETE FROM assets WHERE id IN (${placeholders})`, assetIds);
            }

            db.run('DELETE FROM persons WHERE id = ?', [id]);
        });
        res.status(204).send();
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete person' });
    }
});

module.exports = router;
