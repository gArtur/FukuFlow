/**
 * SQLite helpers and the single asset-reconciliation operation.
 *
 * Snapshot reconciliation invariant: an asset's derived columns are ALWAYS
 * re-derived from `asset_history`, never nudged incrementally.
 *   - `currentValue`   = the latest snapshot's value (by `date DESC, id DESC`)
 *                        - the asset's latest Total Worth.
 *   - `purchaseAmount` = dated Investment Changes plus known opening capital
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
function reconcileAsset(db, assetId, { clearEmptyValue = false } = {}) {
    const derived = db.get(
        `SELECT
            (SELECT value FROM asset_history
                WHERE assetId = ? ORDER BY substr(date, 1, 10) DESC, id DESC LIMIT 1) AS latestValue,
            (SELECT COALESCE(SUM(COALESCE(investmentChange, 0) + COALESCE(openingCapital, 0)), 0) FROM asset_history
                WHERE assetId = ?) AS investedCapital`,
        [assetId, assetId]
    );

    // Startup and legacy restores may contain an untracked imported value.
    // A history mutation that removed the last valuation must clear its derived value.
    if (derived.latestValue === null && !clearEmptyValue) {
        db.run('UPDATE assets SET purchaseAmount = ? WHERE id = ?', [
            derived.investedCapital,
            assetId,
        ]);
        return;
    }
    db.run('UPDATE assets SET currentValue = ?, purchaseAmount = ? WHERE id = ?', [
        derived.latestValue ?? 0,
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

function writeSnapshots(db, assetId, snapshots) {
    if (!db.get('SELECT id FROM assets WHERE id = ?', [assetId])) return false;
    for (const snapshot of snapshots) {
        const { date, value, investmentChange = 0, notes = '', flowKind = null,
            openingCapital = null, transferId = null, requestId = null } = snapshot;
        validateMetadata({ flowKind, investmentChange, openingCapital, transferId });
        if (requestId) {
            const previous = db.get('SELECT * FROM asset_history WHERE assetId = ? AND requestId = ?', [assetId, requestId]);
            if (previous) {
                if (previous.date !== date || previous.value !== value || previous.investmentChange !== investmentChange
                    || previous.notes !== notes || previous.flowKind !== flowKind || previous.openingCapital !== openingCapital
                    || previous.transferId !== transferId) throw new SnapshotConflict('Snapshot request already used for different data');
                continue;
            }
        }
        if (flowKind === 'opening' && db.get('SELECT id FROM asset_history WHERE assetId = ? AND flowKind = ?', [assetId, 'opening'])) {
            throw new SnapshotConflict('An asset already has an opening balance');
        }
        db.run('INSERT INTO asset_history (assetId, date, value, investmentChange, notes, flowKind, openingCapital, transferId, requestId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [assetId, date, value, investmentChange, notes, flowKind, openingCapital, transferId, requestId]);
    }
    assertOpeningFirst(db, assetId);
    reconcileAsset(db, assetId);
    return true;
}

function addSnapshots(db, assetId, snapshots) {
    return db.transaction(() => writeSnapshots(db, assetId, snapshots));
}

function createAssetWithValuation(db, asset, valuation) {
    return db.transaction(() => {
        insertAsset(db, asset);
        writeSnapshots(db, asset.id, [valuation]);
        const derived = db.get('SELECT currentValue, purchaseAmount FROM assets WHERE id = ?', [
            asset.id,
        ]);
        const entry = db.get(
            'SELECT id, date, value, investmentChange, notes, flowKind, openingCapital FROM asset_history WHERE assetId = ?',
            [asset.id]
        );
        if (entry.flowKind !== 'opening') delete entry.openingCapital;
        return { ...asset, ...derived, valueHistory: [entry] };
    });
}

class SnapshotConflict extends Error {}

function assertOpeningFirst(db, assetId) {
    const openings = db.all('SELECT id FROM asset_history WHERE assetId = ? AND flowKind = ?', [assetId, 'opening']);
    if (openings.length === 0) return;
    if (openings.length !== 1) throw new SnapshotConflict('An asset can have only one opening valuation');
    const first = db.get('SELECT id FROM asset_history WHERE assetId = ? ORDER BY substr(date, 1, 10), id LIMIT 1', [assetId]);
    if (openings[0].id !== first.id) throw new SnapshotConflict('The opening valuation must be the first Snapshot. Change its type before adding an earlier Snapshot.');
}

function validateMetadata({ flowKind, investmentChange, openingCapital, transferId }) {
    if (flowKind === 'opening' && investmentChange !== 0) {
        throw new SnapshotConflict('Enter the opening capital separately from Investment Changes');
    }
    if (flowKind !== 'opening' && openingCapital != null) {
        throw new SnapshotConflict('Opening capital belongs to an opening valuation');
    }
    if ((flowKind === 'transfer') !== Boolean(transferId) || (transferId && !investmentChange)) {
        throw new SnapshotConflict('A transfer needs both assets and an amount');
    }
}

function mutateSnapshot(db, snapshotId, mutate) {
    return db.transaction(() => {
        const snapshot = db.get('SELECT * FROM asset_history WHERE id = ?', [snapshotId]);
        if (!snapshot) return false;
        if (snapshot.transferId) throw new SnapshotConflict('Edit or delete both transfer legs together');
        mutate(snapshot);
        assertOpeningFirst(db, snapshot.assetId);
        reconcileAsset(db, snapshot.assetId, { clearEmptyValue: true });
        return true;
    });
}

function updateSnapshot(db, snapshotId, { date, value, investmentChange, notes, flowKind, openingCapital }) {
    return mutateSnapshot(db, snapshotId, previous => {
        const kind = flowKind === undefined ? previous.flowKind : flowKind;
        const capital = openingCapital === undefined ? previous.openingCapital : openingCapital;
        validateMetadata({ flowKind: kind, investmentChange, openingCapital: capital });
        if (kind === 'opening' && db.get('SELECT id FROM asset_history WHERE assetId = ? AND flowKind = ? AND id != ?', [previous.assetId, 'opening', snapshotId])) {
            throw new SnapshotConflict('An asset already has an opening balance');
        }
        db.run('UPDATE asset_history SET date = ?, value = ?, investmentChange = ?, notes = ?, flowKind = ?, openingCapital = ? WHERE id = ?',
            [date, value, investmentChange, notes, kind, capital, snapshotId]);
    });
}

function deleteSnapshot(db, snapshotId) {
    return mutateSnapshot(db, snapshotId, () => {
        db.run('DELETE FROM asset_history WHERE id = ?', [snapshotId]);
    });
}

function deletePerson(db, personId, requireEmpty = false) {
    return db.transaction(() => {
        if (requireEmpty && db.get('SELECT id FROM assets WHERE ownerId = ? LIMIT 1', [personId])) return false;
        // Explicit deletion also covers databases created without a cascade constraint.
        db.run('DELETE FROM asset_history WHERE assetId IN (SELECT id FROM assets WHERE ownerId = ?)', [personId]);
        db.run('DELETE FROM assets WHERE ownerId = ?', [personId]);
        db.run('DELETE FROM persons WHERE id = ?', [personId]);
        return true;
    });
}

module.exports = { insertAsset, createAssetWithValuation, reconcileAsset, addSnapshots, updateSnapshot, deleteSnapshot, deletePerson, SnapshotConflict, validateMetadata, assertOpeningFirst };
