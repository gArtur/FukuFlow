const express = require('express');
const router = express.Router();
const { randomUUID } = require('node:crypto');
const { validateCategory, validateUuidParam } = require('../validation/schemas');

// GET all categories
router.get('/', (req, res) => {
    const db = req.app.locals.db;
    try {
        res.json(db.all('SELECT * FROM categories'));
    } catch {
        res.status(500).json({ error: 'Failed to fetch categories' });
    }
});

// POST create category
router.post('/', validateCategory, (req, res) => {
    const db = req.app.locals.db;
    const { label, color } = req.body;
    const key = label.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const id = randomUUID();

    try {
        db.run('INSERT INTO categories (id, key, label, color, isDefault) VALUES (?, ?, ?, ?, 0)', [id, key, label, color]);
        res.status(201).json({ id, key, label, color, isDefault: 0 });
    } catch {
        res.status(500).json({ error: 'Failed to create category' });
    }
});

// PUT update category
router.put('/:id', validateUuidParam, validateCategory, (req, res) => {
    const db = req.app.locals.db;
    const { label, color } = req.body;
    const { id } = req.params;

    try {
        db.run('UPDATE categories SET label = ?, color = ? WHERE id = ?', [label, color, id]);
        res.json({ id, label, color });
    } catch {
        res.status(500).json({ error: 'Failed to update category' });
    }
});

// DELETE category - blocked if any asset uses it
router.delete('/:id', validateUuidParam, (req, res) => {
    const db = req.app.locals.db;
    const { id } = req.params;

    try {
        const category = db.get('SELECT key FROM categories WHERE id = ?', [id]);
        if (!category) return res.status(404).json({ error: 'Category not found' });
        if (db.get('SELECT id FROM assets WHERE category = ? LIMIT 1', [category.key])) {
            return res.status(409).json({ error: 'Category is in use by one or more assets' });
        }
        db.run('DELETE FROM categories WHERE id = ?', [id]);
        res.status(204).send();
    } catch {
        res.status(500).json({ error: 'Failed to delete category' });
    }
});

module.exports = router;
