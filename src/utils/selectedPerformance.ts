import type { Asset } from '../types';
import { calculateLifetimeGain, type PerformanceDatum, type PerformanceStats } from './performance';
import { calculateSnapshotPeriod } from './previewSnapshot';
import { capitalChangeForSnapshot, hasRecordedCapital, type ScopeFlow } from './scopeFlows';
import { orderedSnapshots } from './snapshotOrder';

/** An initial single-asset history can contain multiple observed values but no daily return basis. */
export function withSameDayPeriodEstimate(
    assets: readonly Asset[],
    calendar: PerformanceStats
): PerformanceStats {
    if (assets.length !== 1) return calendar;
    const asset = assets[0];
    const history = orderedSnapshots(asset.valueHistory).filter(
        entry => entry.date.slice(0, 10) <= calendar.requested.to
    );
    const first = history[0];
    const last = history.at(-1);
    if (history.length < 2 || !first || !last) return calendar;
    const day = first.date.slice(0, 10);
    if (day < calendar.requested.from || last.date.slice(0, 10) !== day) return calendar;

    const movements = history.slice(1);
    const netFlow = movements.reduce((total, entry) => total + (entry.investmentChange ?? 0), 0);
    const estimate = calculateSnapshotPeriod(asset, [first], {
        ...last,
        investmentChange: netFlow,
    });
    if (estimate.calculatedGain === null) return calendar;

    const reasons = estimate.reasons.map(reason =>
        reason === 'same-day-valuation' ? ('same-day-period' as const) : reason
    );
    if (day < calendar.closingDate) reasons.push('carried-valuation');
    const startInvested = capitalChangeForSnapshot(first);
    const initialLifetime = calculateLifetimeGain(
        first.value,
        startInvested,
        hasRecordedCapital(first)
    );
    const opening: PerformanceDatum = {
        date: day,
        snapshotBoundary: 'first',
        valuationDate: day,
        earliestValuationDate: day,
        value: first.value,
        invested: startInvested,
        periodGain: 0,
        periodReturn: first.value > 0 ? 0 : null,
        ...initialLifetime,
        quality: estimate.quality,
        reasons,
    };
    const closing: PerformanceDatum = {
        date: day,
        snapshotBoundary: 'last',
        valuationDate: day,
        earliestValuationDate: day,
        value: calendar.currentValue,
        invested: calendar.currentInvested,
        periodGain: estimate.calculatedGain,
        periodReturn: estimate.gainPercent,
        lifetimeGain: calendar.lifetimeGain,
        lifetimeReturn: calendar.lifetimeReturn,
        quality: estimate.quality,
        reasons,
    };
    const series = [opening, closing];
    if (day < calendar.closingDate)
        series.push({ ...closing, date: calendar.closingDate, snapshotBoundary: undefined });
    const flows: ScopeFlow[] = movements
        .filter(entry => (entry.investmentChange ?? 0) !== 0)
        .map(entry => ({
            assetId: asset.id,
            date: day,
            amount: entry.investmentChange ?? 0,
            kind: 'external',
            estimated: true,
        }));

    return {
        ...calendar,
        history: series,
        openingDate: day,
        startValue: first.value,
        startInvested,
        netFlow,
        weightedCapital: first.value,
        calculatedGain: estimate.calculatedGain,
        gainPercent: estimate.gainPercent,
        quality: estimate.quality,
        reasons,
        flows,
        coverage: calendar.coverage.map(coverage => ({
            ...coverage,
            openingValuationDate: day,
            openingValue: first.value,
            observedInPeriod: true,
        })),
    };
}
