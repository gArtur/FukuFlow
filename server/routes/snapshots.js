const express = require('express');
const router = express.Router();
const { validateSnapshotUpdate, validateIntegerIdParam } = require('../validation/schemas');
const { updateSnapshot, deleteSnapshot, SnapshotConflict } = require('../db-helpers');

// DELETE snapshot
router.delete('/:id', validateIntegerIdParam, (req, res) => {
    const db = req.app.locals.db;
    const snapshotId = req.params.id;

    try {
        if (!deleteSnapshot(db, snapshotId)) {
            return res.status(404).json({ error: 'Snapshot not found' });
        }

        res.status(204).send();
    } catch (err) {
        if (err instanceof SnapshotConflict) return res.status(409).json({ error: err.message });
        res.status(500).json({ error: 'Failed to delete snapshot' });
    }
});

// PUT update snapshot
router.put('/:id', validateIntegerIdParam, validateSnapshotUpdate, (req, res) => {
    const db = req.app.locals.db;
    const snapshotId = req.params.id;

    try {
        if (!updateSnapshot(db, snapshotId, req.body)) {
            return res.status(404).json({ error: 'Snapshot not found' });
        }

        res.json({ id: snapshotId, ...req.body });
    } catch (err) {
        if (err instanceof SnapshotConflict) return res.status(409).json({ error: err.message });
        res.status(500).json({ error: 'Failed to update snapshot' });
    }
});

module.exports = router;
