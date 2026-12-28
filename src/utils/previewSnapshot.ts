import type { Asset, SnapshotInput, ValueEntry } from '../types';
import { isDateOnly } from './dateUtils';
import { calculatePerformance, type PerformanceStats } from './performance';
import { capitalChangeForSnapshot } from './scopeFlows';
import { orderedSnapshots } from './snapshotOrder';

export type SnapshotPeriodResult = Pick<
    PerformanceStats,
    | 'calculatedGain'
    | 'gainPercent'
    | 'openingDate'
    | 'closingDate'
    | 'currentInvested'
    | 'quality'
    | 'reasons'
>;

/** Measure an individual Snapshot against the last preceding Snapshot in close order. */
export function calculateSnapshotPeriod(
    asset: Pick<Asset, 'id' | 'purchaseDate' | 'valuationFrequency'>,
    precedingHistory: readonly ValueEntry[],
    snapshot: ValueEntry
): SnapshotPeriodResult {
    const day = snapshot.date.slice(0, 10);
    const preceding = precedingHistory.at(-1);
    const valueHistory = [...precedingHistory, snapshot];

    if (preceding?.date.slice(0, 10) === day) {
        // Within a calendar day there is no elapsed-day Dietz interval. Estimate
        // the change from the preceding snapshot, treating new funding as closing funding.
        const gain = snapshot.value - preceding.value - (snapshot.investmentChange ?? 0);
        const calculatedGain = Number.isFinite(gain) ? gain : null;
        const rate = (gain / preceding.value) * 100;
        const gainPercent = preceding.value > 0 && Number.isFinite(rate) ? rate : null;
        const reasons: SnapshotPeriodResult['reasons'] = ['same-day-valuation'];
        if (calculatedGain === null || (preceding.value > 0 && gainPercent === null)) {
            reasons.push('invalid-data');
        } else if (preceding.value <= 0) {
            reasons.push('non-positive-previous-valuation');
        }
        return {
            calculatedGain,
            gainPercent,
            openingDate: day,
            closingDate: day,
            currentInvested: valueHistory.reduce(
                (total, entry) => total + capitalChangeForSnapshot(entry),
                0
            ),
            quality: gainPercent === null ? 'unavailable' : 'estimated',
            reasons,
        };
    }

    const priorDate = preceding?.date.slice(0, 10);
    const start = priorDate ? new Date(Date.parse(priorDate) + 86400000) : new Date(day);
    return calculatePerformance([{ ...asset, valueHistory }], start, new Date(day));
}

export function previewSnapshot(
    asset: Asset,
    snapshot: SnapshotInput,
    editingId?: number
): SnapshotPeriodResult | null {
    if (!isDateOnly(snapshot.date)) return null;
    const history = orderedSnapshots(
        asset.valueHistory.filter(entry => editingId === undefined || entry.id !== editingId)
    );
    const id = editingId ?? Math.max(0, ...history.map(entry => entry.id ?? 0)) + 1;
    const closingHistory = history.filter(entry => {
        const day = entry.date.slice(0, 10);
        return day < snapshot.date || (day === snapshot.date && (entry.id ?? 0) < id);
    });
    return calculateSnapshotPeriod(asset, closingHistory, { ...snapshot, id });
}
