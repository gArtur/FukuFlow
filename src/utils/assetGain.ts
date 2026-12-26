import type { Asset, TimeRange } from '../types';
import { portfolioRange } from './dateRange';
import { calculatePerformance } from './performance';

/** Legacy assets may have an imported current value before their first snapshot. */
export function hasKnownAssetValue(asset: Asset): boolean {
    return asset.valueHistory.length > 0 || asset.currentValue !== 0 || asset.purchaseAmount !== 0;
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
}

export interface AssetGain {
    /** Absolute gain in currency. */
    gain: number | null;
    /** Gain as a percentage (0 when the capital basis is non-positive). */
    gainPercent: number | null;
    isPositive: boolean;
    /** Value series for the sparkline (date + value), matching the active window. */
    history: { date: string; value: number }[];
}

/**
 * Single source of truth for an asset's gain/loss, shared by the cards and the table.
 *
 * Defaults to all-time gain (currentValue − purchaseAmount). When `assetsFollowGeneral`
 * is set and a bounded time range is active (anything other than 'MAX'), the gain is
 * rebased to that window using the same money-weighted calculation as the portfolio chart.
 */
export function computeAssetGain(asset: Asset, options: AssetGainOptions = {}): AssetGain {
    const { assetsFollowGeneral, timeRange, customStartDate, customEndDate } = options;

    let gain: number | null = asset.currentValue - asset.purchaseAmount;
    let gainPercent: number | null =
        asset.purchaseAmount > 0 ? (gain / asset.purchaseAmount) * 100 : 0;
    let history: { date: string; value: number }[] = (asset.valueHistory || []).map(h => ({
        date: h.date,
        value: h.value,
    }));

    if (assetsFollowGeneral && timeRange && timeRange !== 'MAX') {
        const range = portfolioRange(
            [asset],
            timeRange,
            customStartDate,
            customEndDate,
            options.today
        );
        const startDate = new Date(range.from);
        const endDate = new Date(range.to);
        const perf = calculatePerformance([asset], startDate, endDate, true);
        gain = perf.calculatedGain;
        gainPercent = perf.gainPercent;
        history = perf.history.map(h => ({ date: h.date, value: h.value }));
    }

    return { gain, gainPercent, isPositive: gain === null || gain >= 0, history };
}
