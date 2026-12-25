const express = require('express');
const router = express.Router();
const { validateSetting } = require('../validation/schemas');

// GET all settings
router.get('/', (req, res) => {
    const db = req.app.locals.db;
    try {
        const rows = db.all('SELECT * FROM settings');
        const settings = rows.reduce((acc, row) => {
            acc[row.key] = row.value;
            return acc;
        }, {});
        res.json(settings);
    } catch {
        res.status(500).json({ error: 'Failed to fetch settings' });
    }
});

// POST update setting
router.post('/', validateSetting, (req, res) => {
    const db = req.app.locals.db;
    const { key, value } = req.body;
    try {
        db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
        res.json({ key, value });
    } catch {
        res.status(500).json({ error: 'Failed to update setting' });
    }
});

module.exports = router;
