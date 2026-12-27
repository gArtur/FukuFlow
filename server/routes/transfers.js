const express = require('express');
const router = express.Router();
const { validate, validateUuidParam } = require('../validation/schemas');
const { saveTransfer, deleteTransfer } = require('../transfers');
const { SnapshotConflict } = require('../db-helpers');

// A caller-generated UUID makes initial save and subsequent edits idempotent.
router.put('/:id', validateUuidParam, validate('transfer'), (req, res) => {
    try {
        if (!saveTransfer(req.app.locals.db, req.params.id, req.body)) {
            return res.status(404).json({ error: 'Transfer asset not found' });
        }
        res.json({ id: req.params.id, ...req.body });
    } catch (error) {
        if (error instanceof SnapshotConflict) return res.status(409).json({ error: error.message });
        res.status(500).json({ error: 'Failed to save transfer' });
    }
});

router.delete('/:id', validateUuidParam, (req, res) => {
    try {
        deleteTransfer(req.app.locals.db, req.params.id);
        res.status(204).send();
    } catch {
        res.status(500).json({ error: 'Failed to delete transfer' });
    }
});

module.exports = router;
