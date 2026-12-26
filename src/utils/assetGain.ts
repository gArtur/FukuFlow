import type { Asset, TimeRange, ValueEntry } from '../types';
import { portfolioRange, type DateRange } from './dateRange';
import {
    calculatePerformance,
    type PerformanceQuality,
    type PerformanceReason,
} from './performance';
import { hasRecordedCapital } from './scopeFlows';

/** Legacy assets may have an imported current value before their first snapshot. */
export function hasKnownAssetValue(asset: Asset): boolean {
    return asset.valueHistory.length > 0 || asset.currentValue !== 0 || asset.purchaseAmount !== 0;
}

/** Historical opening capital is distinct from an initially unknown balance. */
export function hasKnownAssetCapital(asset: Asset): boolean {
    const first = asset.valueHistory.reduce<ValueEntry | undefined>((earliest, snapshot) => {
        if (!earliest) return snapshot;
        const day = snapshot.date.slice(0, 10).localeCompare(earliest.date.slice(0, 10));
        return day < 0 || (day === 0 && (snapshot.id ?? 0) < (earliest.id ?? 0))
            ? snapshot
            : earliest;
    }, undefined);
    return first ? hasRecordedCapital(first) : asset.purchaseAmount !== 0;
}
/** Measured changes require valuations on distinct dates. */
export function hasValuationHistory(asset: Asset): boolean {
    return new Set(asset.valueHistory.map(entry => entry.date.slice(0, 10))).size > 1;
}

export interface AssetGainOptions {
    /** When true and a bounded time range is active, gain reflects that period (Modified-Dietz). */
    assetsFollowGeneral?: boolean;
    timeRange?: TimeRange;
    customStartDate?: string;
    customEndDate?: string;
    today?: string;
    resolvedRange?: DateRange;
}

export interface AssetGain {
    /** Absolute gain in currency. */
    gain: number | null;
    /** Gain as a percentage, unavailable for non-positive capital. */
    gainPercent: number | null;
    isPositive: boolean;
    quality: PerformanceQuality;
    reasons: PerformanceReason[];
    /** Value series for the sparkline (date + value), matching the active window. */
    history: { date: string; value: number }[];
}

/**
 * Single source of truth for an asset's gain/loss, shared by the cards and the table.
 *
 * Defaults to all-time gain (currentValue − purchaseAmount). When `assetsFollowGeneral`
 * is set, the gain is
 * rebased to that window using the same money-weighted calculation as the portfolio chart.
 */
export function computeAssetGain(asset: Asset, options: AssetGainOptions = {}): AssetGain {
    const { assetsFollowGeneral, timeRange, customStartDate, customEndDate } = options;

    const capitalKnown = hasKnownAssetCapital(asset);
    let gain: number | null =
        capitalKnown && Number.isFinite(asset.currentValue - asset.purchaseAmount)
            ? asset.currentValue - asset.purchaseAmount
            : null;
    let gainPercent: number | null =
        gain !== null &&
        asset.purchaseAmount > 0 &&
        Number.isFinite((gain / asset.purchaseAmount) * 100)
            ? (gain / asset.purchaseAmount) * 100
            : null;
    let quality: PerformanceQuality = gainPercent === null ? 'unavailable' : 'measured';
    let reasons: PerformanceReason[] =
        gain === null ? ['missing-opening'] : gainPercent === null ? ['non-positive-basis'] : [];
    let history: { date: string; value: number }[] = (asset.valueHistory || []).map(h => ({
        date: h.date,
        value: h.value,
    }));

    if (assetsFollowGeneral && timeRange) {
        const range =
            options.resolvedRange ??
            portfolioRange([asset], timeRange, customStartDate, customEndDate, options.today);
        const perf = calculatePerformance([asset], new Date(range.from), new Date(range.to));
        gain = perf.calculatedGain;
        gainPercent = perf.gainPercent;
        quality = perf.quality;
        reasons = perf.reasons;
        history = perf.history
            .filter(point => point.valuationDate)
            .map(h => ({ date: h.date, value: h.value }));
    }

    return { gain, gainPercent, isPositive: gain === null || gain >= 0, quality, reasons, history };
}
