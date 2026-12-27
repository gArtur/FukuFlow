const { reconcileAsset, SnapshotConflict } = require('./db-helpers');

/** Recognize only explicit, complete, equal-and-opposite linked movements. */
function completeTransferIds(rows) {
    const groups = new Map();
    for (const row of rows) {
        if (!row.transferId) continue;
        if (!groups.has(row.transferId)) groups.set(row.transferId, []);
        groups.get(row.transferId).push(row);
    }
    const complete = new Set();
    for (const [id, legs] of groups) {
        const source = legs.find(leg => leg.investmentChange < 0);
        const destination = legs.find(leg => leg.investmentChange > 0);
        if (legs.length === 2 && legs.every(leg => leg.flowKind === 'transfer') && source && destination
            && source.assetId !== destination.assetId && source.investmentChange === -destination.investmentChange
            && source.date.slice(0, 10) <= destination.date.slice(0, 10)) complete.add(id);
    }
    return complete;
}

function saveTransfer(db, id, data) {
    return db.transaction(() => {
        const { sourceAssetId, destinationAssetId, sourceDate, destinationDate, sourceValue, destinationValue, amount, notes } = data;
        if (sourceDate.slice(0, 10) > destinationDate.slice(0, 10)) {
            throw new SnapshotConflict('Transfer arrival cannot precede departure');
        }
        const legs = [
            { assetId: sourceAssetId, date: sourceDate, value: sourceValue, change: -amount },
            { assetId: destinationAssetId, date: destinationDate, value: destinationValue, change: amount },
        ];
        const existing = db.all('SELECT * FROM asset_history WHERE transferId = ? ORDER BY id', [id]);
        for (const leg of legs) {
            if (!db.get('SELECT id FROM assets WHERE id = ?', [leg.assetId])) return false;
            if (!db.get('SELECT id FROM asset_history WHERE assetId = ? AND substr(date, 1, 10) <= ? AND (transferId IS NULL OR transferId != ?) LIMIT 1', [leg.assetId, leg.date.slice(0, 10), id])) {
                throw new SnapshotConflict('Each transfer asset needs a recorded opening valuation before the movement');
            }
        }

        // A retry uses the same transfer id. Preserve existing snapshot ids for
        // unchanged legs, and remove replaced legs in the same transaction.
        const retained = new Set();
        const affected = new Set(existing.map(leg => leg.assetId));
        for (const leg of legs) {
            affected.add(leg.assetId);
            const previous = existing.find(row => row.assetId === leg.assetId);
            if (previous) {
                db.run('UPDATE asset_history SET date = ?, value = ?, investmentChange = ?, notes = ?, flowKind = ?, openingCapital = NULL WHERE id = ?', [leg.date, leg.value, leg.change, notes, 'transfer', previous.id]);
                retained.add(previous.id);
            } else {
                db.run('INSERT INTO asset_history (assetId, date, value, investmentChange, notes, flowKind, transferId) VALUES (?, ?, ?, ?, ?, ?, ?)', [leg.assetId, leg.date, leg.value, leg.change, notes, 'transfer', id]);
            }
        }
        for (const row of existing) {
            if (!retained.has(row.id)) db.run('DELETE FROM asset_history WHERE id = ?', [row.id]);
        }
        for (const assetId of affected) reconcileAsset(db, assetId, { clearEmptyValue: true });
        return true;
    });
}

function deleteTransfer(db, id) {
    db.transaction(() => {
        const affected = db.all('SELECT DISTINCT assetId FROM asset_history WHERE transferId = ?', [id]);
        db.run('DELETE FROM asset_history WHERE transferId = ?', [id]);
        for (const { assetId } of affected) reconcileAsset(db, assetId, { clearEmptyValue: true });
    });
}

module.exports = { completeTransferIds, saveTransfer, deleteTransfer };
