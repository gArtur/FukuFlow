import type { Asset, SnapshotInput } from '../types';
import { isDateOnly } from './dateUtils';
import { calculatePerformance } from './performance';

export function previewSnapshot(asset: Asset, snapshot: SnapshotInput, editingId?: number) {
    if (!isDateOnly(snapshot.date)) return null;
    const history = asset.valueHistory.filter(
        entry => editingId === undefined || entry.id !== editingId
    );
    const id = editingId ?? Math.max(0, ...history.map(entry => entry.id ?? 0)) + 1;
    const priorDate = history
        .map(entry => entry.date.slice(0, 10))
        .filter(day => day < snapshot.date)
        .sort()
        .at(-1);
    const start = priorDate ? new Date(Date.parse(priorDate) + 86400000) : new Date(snapshot.date);
    const closingHistory = history.filter(entry => {
        const day = entry.date.slice(0, 10);
        return day < snapshot.date || (day === snapshot.date && (entry.id ?? 0) < id);
    });
    return calculatePerformance(
        [{ ...asset, valueHistory: [...closingHistory, { ...snapshot, id }] }],
        start,
        new Date(snapshot.date)
    );
}
