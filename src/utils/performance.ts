import { previousDay } from './dateUtils';
import type { Asset, ValueEntry } from '../types';
import { monthlyReturns } from './subPeriodReturn';
import { capitalChangeForSnapshot } from './scopeFlows';

export interface PerformanceDatum {
    date: string;
    value: number;
    invested: number;
    /** Actual latest and oldest carried valuations contributing to this point. */
    valuationDate?: string;
    earliestValuationDate?: string;
}

export interface PerformanceStats {
    history: PerformanceDatum[];
    startValue: number;
    startInvested: number;
    currentValue: number;
    currentInvested: number;
    calculatedGain: number | null;
    gainPercent: number | null;
}

export function lacksOpeningBasis(first: ValueEntry) {
    return first.value > 0 && (first.investmentChange ?? 0) <= 0;
}

export function calculatePerformance(
    assets: Asset[],
    startDate: Date,
    endDate: Date,
    includeStartInTimeline: boolean = true
): PerformanceStats {
    if (assets.length === 0) {
        return {
            history: [],
            startValue: 0,
            startInvested: 0,
            currentValue: 0,
            currentInvested: 0,
            calculatedGain: 0,
            gainPercent: 0,
        };
    }

    const processedAssets = assets.map(asset => {
        const history = asset.valueHistory || [];
        const sortedHistory = [...history]
            .map(e => ({
                ...e,
                dateStr: e.date.split('T')[0],
            }))
            .sort((a, b) => a.dateStr.localeCompare(b.dateStr));

        let runningInvested = 0;
        const withRunningTotals = sortedHistory.map(entry => {
            runningInvested += capitalChangeForSnapshot(entry);
            return { ...entry, runningInvested };
        });

        return { sortedHistory: withRunningTotals };
    });

    const allDates = new Set<string>();

    // Add all snapshot dates
    assets.forEach(asset => {
        (asset.valueHistory || []).forEach(entry => {
            allDates.add(entry.date.split('T')[0]);
        });
    });

    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().slice(0, 10);
    // A snapshot on day one is already a closing balance. Start from the preceding close.
    const needsOpening = includeStartInTimeline && allDates.has(startDateStr);
    allDates.add(endDateStr);
    if (includeStartInTimeline) allDates.add(startDateStr);
    const filteredDates = [...allDates].filter(d => d >= startDateStr && d <= endDateStr).sort();
    if (needsOpening && filteredDates.length) filteredDates.unshift(previousDay(startDateStr));

    const findLatestEntryIndex = (history: { dateStr: string }[], targetDate: string): number => {
        let left = 0,
            right = history.length - 1,
            result = -1;
        while (left <= right) {
            const mid = Math.floor((left + right) / 2);
            if (history[mid].dateStr <= targetDate) {
                result = mid;
                left = mid + 1;
            } else {
                right = mid - 1;
            }
        }
        return result;
    };

    const historyTimeline = filteredDates.map(date => {
        let totalValue = 0;
        let totalInvested = 0;
        const valuationDates: string[] = [];

        processedAssets.forEach(({ sortedHistory }) => {
            const idx = findLatestEntryIndex(sortedHistory, date);
            if (idx >= 0) {
                totalValue += sortedHistory[idx].value;
                totalInvested += sortedHistory[idx].runningInvested;
                valuationDates.push(sortedHistory[idx].dateStr);
            }
        });

        valuationDates.sort();
        return {
            date,
            value: totalValue,
            invested: totalInvested,
            valuationDate: valuationDates.at(-1),
            earliestValuationDate: valuationDates[0],
        };
    });

    const currentValue =
        historyTimeline.length > 0 ? historyTimeline[historyTimeline.length - 1].value : 0;
    const currentInvested =
        historyTimeline.length > 0 ? historyTimeline[historyTimeline.length - 1].invested : 0;
    const startValue = historyTimeline.length > 0 ? historyTimeline[0].value : 0;
    const startInvested = historyTimeline.length > 0 ? historyTimeline[0].invested : 0;

    const missingValuations =
        processedAssets.some(({ sortedHistory }) => sortedHistory.length > 0) &&
        !historyTimeline.some(point => point.valuationDate);
    const missingBasis =
        missingValuations ||
        (includeStartInTimeline &&
            processedAssets.some(({ sortedHistory }) => {
                const first = sortedHistory[0];
                return (
                    first &&
                    first.dateStr >= startDateStr &&
                    first.dateStr <= endDateStr &&
                    lacksOpeningBasis(first)
                );
            }));

    const startTotalGain = startValue - startInvested;
    const endTotalGain = currentValue - currentInvested;
    const calculatedGain = endTotalGain - startTotalGain;

    const investedChange = currentInvested - startInvested;
    const averageCapital = startValue + investedChange;

    const gainPercent = averageCapital > 0 ? (calculatedGain / averageCapital) * 100 : 0;

    return {
        history: historyTimeline,
        startValue,
        startInvested,
        currentValue,
        currentInvested,
        calculatedGain: missingBasis ? null : calculatedGain,
        gainPercent: missingBasis ? null : gainPercent,
    };
}

// Per-date money-weighted (Modified-Dietz) period return, rebased so the first
// point of the series is 0%. Its endpoint equals the headline period gain%, so
// the Performance line and the header agree. When the period-start capital basis
// is non-positive the return is 0%, keeping the line on the baseline.
// See docs/adr/0001-performance-view-shows-period-return.md.
export function toPeriodReturnSeries(history: PerformanceDatum[]): number[] {
    if (history.length === 0) return [];
    const base = history[0];
    const baseGain = base.value - base.invested;
    return history.map(({ value, invested }) => {
        const periodGain = value - invested - baseGain;
        const basis = base.value + (invested - base.invested);
        return basis > 0 ? (periodGain / basis) * 100 : 0;
    });
}

export function calculateCAGR(history: PerformanceDatum[], gainPercent: number): number {
    if (history.length < 2) return 0;
    const ms =
        new Date(history[history.length - 1].date).getTime() - new Date(history[0].date).getTime();
    const years = ms / (365.25 * 24 * 60 * 60 * 1000);
    if (years < 0.1) return gainPercent;
    // Annualise the already cash-flow-adjusted gainPercent (Modified Dietz return).
    // Using raw endValue/startValue would inflate CAGR by treating deposits as returns.
    return (Math.pow(1 + gainPercent / 100, 1 / years) - 1) * 100;
}

export function calculateMaxDrawdown(history: PerformanceDatum[]): number | null {
    if (history.length < 2) return null;
    const returns = monthlyReturns(history);
    if (returns.length === 0) return null;

    // Build a wealth index from cash-flow-adjusted returns, then find peak-to-trough.
    let peak = 1;
    let wealth = 1;
    let maxDD = 0;
    for (const r of returns) {
        wealth *= 1 + r / 100;
        if (wealth > peak) peak = wealth;
        const dd = ((wealth - peak) / peak) * 100;
        if (dd < maxDD) maxDD = dd;
    }
    return maxDD;
}

export function calculateVolatilityFromHistory(history: PerformanceDatum[]): number {
    const returns = monthlyReturns(history);
    if (returns.length === 0) return 0;
    const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
    const variance = returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / returns.length;
    return Math.sqrt(variance);
}
