import type { Asset, SnapshotInput } from '../types';
import { isDateOnly } from './dateUtils';
import { calculatePerformance, type PerformanceStats } from './performance';
import { capitalChangeForSnapshot } from './scopeFlows';
import { orderedSnapshots } from './snapshotOrder';

export type SnapshotPerformancePreview = Pick<
    PerformanceStats,
    'calculatedGain' | 'gainPercent' | 'openingDate' | 'closingDate' | 'currentInvested' | 'reasons'
> & { sameDay?: boolean };

export function previewSnapshot(
    asset: Asset,
    snapshot: SnapshotInput,
    editingId?: number
): SnapshotPerformancePreview | null {
    if (!isDateOnly(snapshot.date)) return null;
    const history = orderedSnapshots(
        asset.valueHistory.filter(entry => editingId === undefined || entry.id !== editingId)
    );
    const id = editingId ?? Math.max(0, ...history.map(entry => entry.id ?? 0)) + 1;
    const closingHistory = history.filter(entry => {
        const day = entry.date.slice(0, 10);
        return day < snapshot.date || (day === snapshot.date && (entry.id ?? 0) < id);
    });
    const preceding = closingHistory.at(-1);
    const closing = { ...snapshot, id };
    const valueHistory = [...closingHistory, closing];

    if (preceding?.date.slice(0, 10) === snapshot.date) {
        // Within a calendar day there is no elapsed-day Dietz interval. Estimate
        // the change from the preceding snapshot, treating new funding as closing funding.
        const gain = snapshot.value - preceding.value - snapshot.investmentChange;
        const calculatedGain = Number.isFinite(gain) ? gain : null;
        const rate = (gain / preceding.value) * 100;
        const gainPercent = preceding.value > 0 && Number.isFinite(rate) ? rate : null;
        const reasons: SnapshotPerformancePreview['reasons'] = [];
        if (calculatedGain === null || (preceding.value > 0 && gainPercent === null)) {
            reasons.push('invalid-data');
        } else if (preceding.value <= 0) {
            reasons.push('non-positive-basis');
        }
        return {
            calculatedGain,
            gainPercent,
            openingDate: snapshot.date,
            closingDate: snapshot.date,
            currentInvested: valueHistory.reduce(
                (total, entry) => total + capitalChangeForSnapshot(entry),
                0
            ),
            reasons,
            sameDay: true,
        };
    }

    const priorDate = preceding?.date.slice(0, 10);
    const start = priorDate ? new Date(Date.parse(priorDate) + 86400000) : new Date(snapshot.date);
    return calculatePerformance([{ ...asset, valueHistory }], start, new Date(snapshot.date));
}
