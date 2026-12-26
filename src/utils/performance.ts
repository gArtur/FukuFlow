import { previousDay, isDateOnly } from './dateUtils';
import type { Asset, ValueEntry } from '../types';
import { monthlyReturns } from './subPeriodReturn';
import {
    capitalChangeForSnapshot,
    hasRecordedCapital,
    resolveScopeFlows,
    type ScopeFlow,
} from './scopeFlows';

export type PerformanceQuality = 'measured' | 'estimated' | 'unavailable';

export type PerformanceReason =
    | 'no-valuation'
    | 'no-observations'
    | 'missing-opening'
    | 'incomplete-scope'
    | 'carried-valuation'
    | 'estimated-flow'
    | 'shortened-period'
    | 'no-exposure'
    | 'non-positive-basis'
    | 'invalid-data';

export const performanceReasonLabels: Record<PerformanceReason, string> = {
    'no-valuation': 'No valuation by the selected closing day',
    'no-observations': 'No new valuation during this period',
    'missing-opening': 'Opening valuation is unavailable',
    'incomplete-scope': 'Some assets have no recorded valuation',
    'carried-valuation': 'Valuation carried forward from an earlier date',
    'estimated-flow': 'Opening or movement classification is estimated',
    'shortened-period': 'Measurement begins with the first recorded opening valuation',
    'no-exposure': 'No capital at work during this period',
    'non-positive-basis': 'Weighted capital is non-positive',
    'invalid-data': 'Financial inputs are not finite',
};

export interface PerformanceDatum {
    date: string;
    value: number;
    invested: number;
    /** Actual latest and oldest carried valuations contributing to this point. */
    valuationDate?: string;
    earliestValuationDate?: string;
    periodGain?: number | null;
    periodReturn?: number | null;
    lifetimeGain?: number | null;
    lifetimeReturn?: number | null;
    quality?: PerformanceQuality;
    reasons?: PerformanceReason[];
}

export interface PerformanceStats {
    history: PerformanceDatum[];
    requested: { from: string; to: string };
    openingDate: string;
    closingDate: string;
    startValue: number;
    startInvested: number;
    currentValue: number;
    currentInvested: number;
    netFlow: number | null;
    coverage: {
        assetId: string;
        openingValuationDate?: string;
        closingValuationDate?: string;
        observedInPeriod: boolean;
    }[];
    flows: ScopeFlow[];
    weightedCapital: number | null;
    calculatedGain: number | null;
    gainPercent: number | null;
    lifetimeGain: number | null;
    lifetimeReturn: number | null;
    quality: PerformanceQuality;
    reasons: PerformanceReason[];
}

interface Valuation {
    date: string;
    value: number;
    invested: number;
    capitalKnown: boolean;
}

interface Boundary extends PerformanceDatum {
    capitalKnown: boolean;
    missing: boolean;
}

function dayDistance(start: string, end: string) {
    return (Date.parse(end) - Date.parse(start)) / 86400000;
}

/** A closing-day movement has zero capital weight, under the EOD convention. */
export function modifiedDietz(
    opening: number,
    closing: number,
    from: string,
    to: string,
    flows: readonly Pick<ScopeFlow, 'date' | 'amount'>[]
) {
    const duration = dayDistance(from, to);
    const netFlow = flows.reduce((sum, flow) => sum + flow.amount, 0);
    const absolute = closing - opening - netFlow;
    const weightedCapital =
        duration > 0
            ? opening +
              flows.reduce(
                  (sum, flow) => sum + flow.amount * (dayDistance(flow.date, to) / duration),
                  0
              )
            : null;
    const calculatedGain = Number.isFinite(absolute) ? absolute : null;
    const rawReturn =
        weightedCapital !== null &&
        Number.isFinite(weightedCapital) &&
        weightedCapital > 0 &&
        calculatedGain !== null
            ? (calculatedGain / weightedCapital) * 100
            : null;
    return {
        netFlow: Number.isFinite(netFlow) ? netFlow : null,
        weightedCapital:
            weightedCapital !== null && Number.isFinite(weightedCapital) ? weightedCapital : null,
        calculatedGain,
        gainPercent: rawReturn !== null && Number.isFinite(rawReturn) ? rawReturn : null,
    };
}

/** Transitional predicate used by the legacy report adapter, pending its migration. */
export function lacksOpeningBasis(first: ValueEntry) {
    return first.value > 0 && (first.investmentChange ?? 0) <= 0;
}

function latestBefore(history: Valuation[], date: string): Valuation | undefined {
    let left = 0;
    let right = history.length - 1;
    while (left <= right) {
        const mid = Math.floor((left + right) / 2);
        if (history[mid].date <= date) left = mid + 1;
        else right = mid - 1;
    }
    return history[right];
}

/**
 * Canonical inclusive requested period, using the previous closing day as the
 * opening boundary. With no prior observation, a first recorded opening balance
 * supplies the measured baseline. All prefixes use the same dated scope flows.
 */
export function calculatePerformance(
    assets: Asset[],
    startDate: Date,
    endDate: Date,
    _legacyIncludeStart?: boolean
): PerformanceStats {
    const start = startDate.toISOString().slice(0, 10);
    const end = endDate.toISOString().slice(0, 10);
    const scope = resolveScopeFlows(assets);
    const histories = assets.map(asset => {
        let invested = 0;
        let capitalKnown = true;
        const snapshots = [...asset.valueHistory]
            .filter(snapshot => isDateOnly(snapshot.date.slice(0, 10)))
            .sort(
                (a, b) =>
                    a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) ||
                    (a.id ?? 0) - (b.id ?? 0)
            );
        const history = snapshots.map((snapshot, index) => {
            invested += capitalChangeForSnapshot(snapshot);
            if (index === 0) capitalKnown = hasRecordedCapital(snapshot);
            return {
                date: snapshot.date.slice(0, 10),
                value: snapshot.value,
                invested,
                capitalKnown,
            };
        });
        const first = snapshots[0];
        const knownInception = first?.flowKind === 'external' && (first.investmentChange ?? 0) > 0;
        return {
            assetId: asset.id,
            history,
            purchaseDate: asset.purchaseDate.slice(0, 10),
            knownInception,
        };
    });
    const dates = [
        ...new Set(histories.flatMap(({ history }) => history.map(point => point.date))),
    ].sort();
    const openingBoundary = previousDay(start);
    const first = dates.find(date => date >= start && date <= end);
    const previous = dates.some(date => date <= openingBoundary);
    const firstFlows = scope.flows.filter(flow => flow.date === first);
    const firstOpening =
        !previous &&
        first &&
        firstFlows.length > 0 &&
        firstFlows.every(flow => flow.kind === 'scope-entry');
    const openingDate = firstOpening ? first : openingBoundary;

    const boundary = (date: string): Boundary => {
        let value = scope.inTransitValueAt(date);
        let invested = scope.inTransitValueAt(date);
        let capitalKnown = true;
        let missing = false;
        const valuationDates: string[] = [];
        for (const { history, purchaseDate, knownInception } of histories) {
            const point = latestBefore(history, date);
            if (point) {
                value += point.value;
                invested += point.invested;
                capitalKnown &&= point.capitalKnown;
                valuationDates.push(point.date);
            } else if (purchaseDate <= date && !knownInception) {
                missing = true;
                capitalKnown = false;
            }
        }
        valuationDates.sort();
        return {
            date,
            value,
            invested,
            valuationDate: valuationDates.at(-1),
            earliestValuationDate: valuationDates[0],
            capitalKnown,
            missing,
        };
    };
    const opening = boundary(openingDate);
    const flows = scope.flows.filter(flow => openingDate < flow.date && flow.date <= end);
    const startingBalances = scope.openingBalances.filter(balance => balance.date === openingDate);
    const startingEstimated = startingBalances.some(balance => balance.estimated);
    const shortened = openingDate > openingBoundary;
    const seriesDates = [
        ...new Set([openingDate, ...dates.filter(date => openingDate < date && date <= end), end]),
    ].sort();
    const closing = boundary(end);

    function resultAt(point: Boundary) {
        const prefixFlows = flows.filter(flow => flow.date <= point.date);
        const reasons: PerformanceReason[] = [];
        const isBaseline = point.date === openingDate;
        const hasObservation = dates.some(date => date > openingDate && date <= point.date);
        const knownFunding = prefixFlows.some(
            flow => flow.kind === 'external' && !flow.estimated && flow.amount > 0
        );
        const baselineHasFunding = flows.some(
            flow => flow.kind === 'external' && !flow.estimated && flow.amount > 0
        );
        if (!point.valuationDate) reasons.push('no-valuation');
        if (!isBaseline && !hasObservation) reasons.push('no-observations');
        if (!opening.valuationDate && !knownFunding && !isBaseline) reasons.push('missing-opening');
        if (opening.missing || point.missing) reasons.push('incomplete-scope');
        if (
            (opening.earliestValuationDate && opening.earliestValuationDate < openingDate) ||
            (point.earliestValuationDate && point.earliestValuationDate < point.date)
        )
            reasons.push('carried-valuation');
        if (startingEstimated || prefixFlows.some(flow => flow.estimated))
            reasons.push('estimated-flow');
        if (shortened) reasons.push('shortened-period');
        const math = modifiedDietz(
            opening.value,
            point.value,
            openingDate,
            point.date,
            prefixFlows
        );
        const invalidAmounts =
            !Number.isFinite(point.value) ||
            !Number.isFinite(opening.value) ||
            !Number.isFinite(math.netFlow) ||
            math.calculatedGain === null;
        if (invalidAmounts) reasons.push('invalid-data');
        if (
            !isBaseline &&
            (math.weightedCapital === null ||
                (math.weightedCapital > 0 && math.gainPercent === null)) &&
            !reasons.includes('invalid-data')
        )
            reasons.push('invalid-data');
        if (!isBaseline && math.weightedCapital !== null && math.weightedCapital <= 0)
            reasons.push(
                opening.value === 0 && prefixFlows.every(flow => flow.amount === 0)
                    ? 'no-exposure'
                    : 'non-positive-basis'
            );
        const noAmount =
            invalidAmounts ||
            reasons.some(reason =>
                ['no-valuation', 'no-observations', 'missing-opening'].includes(reason)
            );
        const calculatedGain = isBaseline
            ? !invalidAmounts && (point.valuationDate || baselineHasFunding)
                ? 0
                : null
            : noAmount
              ? null
              : math.calculatedGain;
        const gainPercent = isBaseline
            ? !invalidAmounts && ((point.valuationDate && opening.value > 0) || baselineHasFunding)
                ? 0
                : null
            : noAmount
              ? null
              : math.gainPercent;
        const lifetimeGain =
            point.valuationDate &&
            point.capitalKnown &&
            Number.isFinite(point.value - point.invested)
                ? point.value - point.invested
                : null;
        const lifetimeReturn =
            lifetimeGain !== null &&
            point.invested > 0 &&
            Number.isFinite((lifetimeGain / point.invested) * 100)
                ? (lifetimeGain / point.invested) * 100
                : null;
        const quality: PerformanceQuality =
            gainPercent === null ? 'unavailable' : reasons.length ? 'estimated' : 'measured';
        return {
            ...math,
            calculatedGain,
            gainPercent,
            lifetimeGain,
            lifetimeReturn,
            quality,
            reasons,
        };
    }
    const history = assets.length
        ? seriesDates.map(date => {
              const point = boundary(date);
              const result = resultAt(point);
              return {
                  ...point,
                  periodGain: result.calculatedGain,
                  periodReturn: result.gainPercent,
                  lifetimeGain: result.lifetimeGain,
                  lifetimeReturn: result.lifetimeReturn,
                  quality: result.quality,
                  reasons: result.reasons,
              };
          })
        : [];
    const result = resultAt(closing);
    // A single closing observation supplies a baseline but no period return.
    if (openingDate === end) {
        result.calculatedGain = null;
        result.gainPercent = null;
        result.quality = 'unavailable';
        if (!result.reasons.includes('no-observations')) result.reasons.push('no-observations');
        const last = history.at(-1);
        if (last)
            Object.assign(last, {
                periodGain: null,
                periodReturn: null,
                quality: 'unavailable',
                reasons: result.reasons,
            });
    }
    return {
        history,
        requested: { from: start, to: end },
        openingDate,
        closingDate: end,
        startValue: opening.value,
        startInvested: opening.invested,
        currentValue: closing.value,
        currentInvested: closing.invested,
        coverage: histories.map(({ assetId, history }) => ({
            assetId,
            openingValuationDate: latestBefore(history, openingDate)?.date,
            closingValuationDate: latestBefore(history, end)?.date,
            observedInPeriod: history.some(point => openingDate < point.date && point.date <= end),
        })),
        flows,
        ...result,
    };
}

/** Rendering reads the same normalized percentages used by the period headline. */
export function toPeriodReturnSeries(history: PerformanceDatum[]): (number | null)[] {
    return history.map(point => point.periodReturn ?? null);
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
