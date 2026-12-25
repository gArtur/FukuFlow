/**
 * SQLite helpers and the single asset-reconciliation operation.
 *
 * Snapshot reconciliation invariant: an asset's derived columns are ALWAYS
 * re-derived from `asset_history`, never nudged incrementally.
 *   - `currentValue`   = the latest snapshot's value (by `date DESC, id DESC`)
 *                        - the asset's latest Total Worth.
 *   - `purchaseAmount` = `SUM(investmentChange)` over all snapshots
 *                        - the asset's Invested Capital.
 * (The columns are named `currentValue`/`purchaseAmount` for historical
 * reasons; renaming them is out of scope. See CONTEXT.md for the vocabulary.)
 *
 * Every snapshot mutation must call `reconcileAsset` after changing history,
 * inside a database transaction.
 */

/**
 * Re-derive an asset's `currentValue` and `purchaseAmount` from its snapshot
 * history. This is the per-asset form of the startup reconciliation.
 * @param {string} assetId
 */
function reconcileAsset(db, assetId) {
    const derived = db.get(
        `SELECT
            (SELECT value FROM asset_history
                WHERE assetId = ? ORDER BY date DESC, id DESC LIMIT 1) AS latestValue,
            (SELECT COALESCE(SUM(investmentChange), 0) FROM asset_history
                WHERE assetId = ?) AS investedCapital`,
        [assetId, assetId]
    );

    // No snapshots remain: re-derive Invested Capital (0) but leave the last
    // known Total Worth untouched, mirroring startup reconciliation.
    if (derived.latestValue === null) {
        db.run('UPDATE assets SET purchaseAmount = ? WHERE id = ?', [
            derived.investedCapital,
            assetId,
        ]);
        return;
    }

    db.run('UPDATE assets SET currentValue = ?, purchaseAmount = ? WHERE id = ?', [
        derived.latestValue,
        derived.investedCapital,
        assetId,
    ]);
}

function insertAsset(db, asset) {
    const { id, name, category, ownerId, purchaseAmount, purchaseDate, currentValue, symbol, valuationFrequency } = asset;
    return db.run(
        'INSERT INTO assets (id, name, category, ownerId, purchaseAmount, purchaseDate, currentValue, symbol, valuationFrequency) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [id, name, category, ownerId, purchaseAmount, purchaseDate, currentValue, symbol, valuationFrequency]
    );
}

function addSnapshots(db, assetId, snapshots) {
    return db.transaction(() => {
        if (!db.get('SELECT id FROM assets WHERE id = ?', [assetId])) return false;
        for (const { date, value, investmentChange = 0, notes = '' } of snapshots) {
            db.run('INSERT INTO asset_history (assetId, date, value, investmentChange, notes) VALUES (?, ?, ?, ?, ?)',
                [assetId, date, value, investmentChange, notes]);
        }
        reconcileAsset(db, assetId);
        return true;
    });
}

function mutateSnapshot(db, snapshotId, mutate) {
    return db.transaction(() => {
        const snapshot = db.get('SELECT assetId FROM asset_history WHERE id = ?', [snapshotId]);
        if (!snapshot) return false;
        mutate();
        reconcileAsset(db, snapshot.assetId);
        return true;
    });
}

function updateSnapshot(db, snapshotId, { date, value, investmentChange, notes }) {
    return mutateSnapshot(db, snapshotId, () => {
        db.run('UPDATE asset_history SET date = ?, value = ?, investmentChange = ?, notes = ? WHERE id = ?',
            [date, value, investmentChange, notes, snapshotId]);
    });
}

function deleteSnapshot(db, snapshotId) {
    return mutateSnapshot(db, snapshotId, () => {
        db.run('DELETE FROM asset_history WHERE id = ?', [snapshotId]);
    });
}

function deletePerson(db, personId) {
    db.transaction(() => {
        // Explicit deletion also covers databases created without a cascade constraint.
        db.run('DELETE FROM asset_history WHERE assetId IN (SELECT id FROM assets WHERE ownerId = ?)', [personId]);
        db.run('DELETE FROM assets WHERE ownerId = ?', [personId]);
        db.run('DELETE FROM persons WHERE id = ?', [personId]);
    });
}

module.exports = { insertAsset, reconcileAsset, addSnapshots, updateSnapshot, deleteSnapshot, deletePerson };
