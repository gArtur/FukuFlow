import { previousDay, isDateOnly, calendarMonthAnniversary } from './dateUtils';
import type { Asset, ValuationFrequency } from '../types';
import { valuationValidThrough } from './valuationFreshness';
import { orderedSnapshots } from './snapshotOrder';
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
    | 'same-day-valuation'
    | 'same-day-period'
    | 'non-positive-previous-valuation'
    | 'invalid-data';

export const performanceReasonLabels: Record<PerformanceReason, string> = {
    'no-valuation': 'No valuation recorded by the end date',
    'no-observations': 'No new valuation during this period',
    'missing-opening': 'No valuation at the start of this period',
    'incomplete-scope': 'Some assets are missing a valuation',
    'carried-valuation': 'Using the last recorded valuations',
    'estimated-flow': 'Some opening balances or investment changes are estimated',
    'shortened-period': 'Return is calculated from the first recorded valuation',
    'no-exposure': 'No capital at work during this period',
    'non-positive-basis': 'There is not enough invested capital to calculate a return',
    'same-day-valuation': 'Compared with the previous valuation on this date',
    'same-day-period': 'Estimated from the first and last valuations on the same day',
    'non-positive-previous-valuation':
        'The previous valuation must be positive to calculate a return',
    'invalid-data': 'Some recorded values are invalid',
};

export function describeReturnQuality(
    quality?: PerformanceQuality,
    reasons: readonly PerformanceReason[] = []
) {
    const status =
        quality === 'estimated'
            ? 'Estimated return'
            : quality === 'unavailable'
              ? 'Return unavailable'
              : '';
    return (
        [status, ...reasons.map(reason => performanceReasonLabels[reason])]
            .filter(Boolean)
            .join('. ') || undefined
    );
}

export interface PerformanceDatum {
    date: string;
    snapshotBoundary?: 'first' | 'last';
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
        valuationFrequency?: ValuationFrequency;
        openingValuationDate?: string;
        openingValuationRequired: boolean;
        openingValue?: number;
        closingValuationDate?: string;
        closingValuationRequired: boolean;
        closingValue?: number;
        observedInPeriod: boolean;
        /** Known zero value for the entire measured interval, with no capital movement. */
        inactive: boolean;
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
    hasMovement: boolean;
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

/** Lifetime monetary gain and percentage, when historical invested capital is recorded. */
export function calculateLifetimeGain(value: number, invested: number, capitalKnown: boolean) {
    const gain = capitalKnown && Number.isFinite(value - invested) ? value - invested : null;
    const rate = gain !== null && invested > 0 ? (gain / invested) * 100 : null;
    return {
        lifetimeGain: gain,
        lifetimeReturn: rate !== null && Number.isFinite(rate) ? rate : null,
    };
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
    assets: readonly Pick<Asset, 'id' | 'purchaseDate' | 'valueHistory' | 'valuationFrequency'>[],
    startDate: Date,
    endDate: Date
): PerformanceStats {
    const start = startDate.toISOString().slice(0, 10);
    const end = endDate.toISOString().slice(0, 10);
    const scope = resolveScopeFlows(assets);
    const histories = assets.map(asset => {
        let invested = 0;
        let capitalKnown = true;
        const snapshots = orderedSnapshots(asset.valueHistory);
        const history = snapshots.map((snapshot, index) => {
            const change = capitalChangeForSnapshot(snapshot);
            invested += change;
            if (index === 0) capitalKnown = hasRecordedCapital(snapshot);
            return {
                date: snapshot.date.slice(0, 10),
                value: snapshot.value,
                invested,
                capitalKnown,
                hasMovement: change !== 0 || (snapshot.investmentChange ?? 0) !== 0,
            };
        });
        const first = snapshots[0];
        const knownInception = first?.flowKind === 'external' && (first.investmentChange ?? 0) > 0;
        return {
            assetId: asset.id,
            valuationFrequency: asset.valuationFrequency,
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
    // Identify exposure once for each holding; repeated confirmations of zero do not create exposure.
    const openingEvidence = histories.map(
        ({ assetId, history, valuationFrequency, purchaseDate, knownInception }) => ({
            assetId,
            history,
            valuationFrequency,
            purchaseDate,
            knownInception,
            opening: latestBefore(history, openingDate),
            firstObservation: history.find(point => point.date > openingDate)?.date,
            firstExposure: history.find(
                point => point.date > openingDate && (point.value !== 0 || point.hasMovement)
            )?.date,
            firstMovement: flows.find(flow => flow.assetId === assetId)?.date,
        })
    );

    function coverageAt(date: string): PerformanceStats['coverage'] {
        return openingEvidence.map(
            ({
                assetId,
                history,
                valuationFrequency,
                purchaseDate,
                knownInception,
                opening,
                firstObservation,
                firstExposure,
                firstMovement,
            }) => {
                const closing = latestBefore(history, date);
                return {
                    assetId,
                    valuationFrequency,
                    openingValuationDate: opening?.date,
                    openingValuationRequired:
                        Boolean(opening) || (!knownInception && purchaseDate <= openingDate),
                    openingValue: opening?.value,
                    closingValuationDate: closing?.date,
                    closingValuationRequired:
                        Boolean(closing) || (!knownInception && purchaseDate <= date),
                    closingValue: closing?.value,
                    observedInPeriod: Boolean(firstObservation && firstObservation <= date),
                    inactive:
                        openingDate === openingBoundary &&
                        opening?.value === 0 &&
                        closing?.value === 0 &&
                        (!firstExposure || firstExposure > date) &&
                        (!firstMovement || firstMovement > date),
                };
            }
        );
    }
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
        const coverage = coverageAt(point.date);
        const valuedAssets = coverage.filter(
            asset => asset.openingValuationDate || asset.closingValuationDate
        );
        const allInactive =
            opening.value === 0 &&
            point.value === 0 &&
            valuedAssets.length > 0 &&
            valuedAssets.every(asset => asset.inactive) &&
            !opening.missing &&
            !point.missing;
        const hasObservation =
            allInactive || coverage.some(asset => asset.observedInPeriod && !asset.inactive);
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
            coverage.some(
                asset =>
                    !asset.inactive &&
                    ((asset.openingValuationDate && asset.openingValuationDate < openingDate) ||
                        (asset.closingValuationDate && asset.closingValuationDate < point.date))
            )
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
        const { lifetimeGain, lifetimeReturn } = calculateLifetimeGain(
            point.value,
            point.invested,
            Boolean(point.valuationDate) && point.capitalKnown
        );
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
        coverage: coverageAt(end),
        flows,
        ...result,
    };
}

/** Rendering reads the same normalized percentages used by the period headline. */
export function toPeriodReturnSeries(history: PerformanceDatum[]): (number | null)[] {
    return history.map(point => point.periodReturn ?? null);
}
/** Count full anniversaries backwards from the closing boundary, then the remaining days. */
function calendarYears(from: string, to: string) {
    let years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
    if (calendarMonthAnniversary(to, -12 * years) < from) years--;
    const last = calendarMonthAnniversary(to, -12 * years);
    const next = calendarMonthAnniversary(to, -12 * (years + 1));
    return years + dayDistance(from, last) / dayDistance(next, last);
}

export interface AnnualizedValuationIssue {
    assetId: string;
    boundary: 'opening' | 'closing';
    boundaryDate: string;
    frequency: ValuationFrequency;
    valuationDate?: string;
    validThrough?: string;
    reason: 'missing' | 'overdue' | 'invalid';
}

export interface AnnualizedReturnDetails {
    value: number | null;
    quality: PerformanceQuality;
    reason?: string;
    issues: AnnualizedValuationIssue[];
}

/** Annual equivalent of the full-period Modified Dietz estimate with adequate valuation coverage. */
export function annualizedReturnDetails(performance: PerformanceStats): AnnualizedReturnDetails {
    const {
        openingDate,
        closingDate,
        gainPercent,
        weightedCapital,
        coverage,
        flows,
        reasons,
        startValue,
        currentValue,
    } = performance;
    const issues: AnnualizedValuationIssue[] = [];
    function checkBoundary(
        asset: PerformanceStats['coverage'][number],
        boundary: 'opening' | 'closing',
        boundaryDate: string,
        valuationDate: string | undefined,
        required: boolean
    ) {
        const frequency = asset.valuationFrequency ?? 'monthly';
        const validThrough = valuationDate && valuationValidThrough(valuationDate, frequency);
        const reason = !valuationDate
            ? required
                ? 'missing'
                : undefined
            : !validThrough || valuationDate > boundaryDate
              ? 'invalid'
              : validThrough < boundaryDate
                ? 'overdue'
                : undefined;
        if (reason)
            issues.push({
                assetId: asset.assetId,
                boundary,
                boundaryDate,
                frequency,
                valuationDate,
                validThrough: validThrough || undefined,
                reason,
            });
    }
    const unavailable = (reason: string): AnnualizedReturnDetails => ({
        value: null,
        quality: 'unavailable',
        reason,
        issues,
    });
    const available = (value: number): AnnualizedReturnDetails => ({
        value,
        quality: performance.quality,
        issues,
    });
    if (!isDateOnly(openingDate) || !isDateOnly(closingDate) || closingDate < openingDate)
        return unavailable('Check the start and end dates');
    for (const asset of coverage) {
        if (asset.inactive) continue;
        checkBoundary(
            asset,
            'opening',
            openingDate,
            asset.openingValuationDate,
            asset.openingValuationRequired
        );
        checkBoundary(
            asset,
            'closing',
            closingDate,
            asset.closingValuationDate,
            asset.closingValuationRequired
        );
    }
    const years = calendarYears(openingDate, closingDate);
    if (!Number.isFinite(years) || years < 1) return unavailable('1 year required');
    if (
        gainPercent === null ||
        !Number.isFinite(gainPercent) ||
        gainPercent < -100 ||
        weightedCapital === null ||
        !Number.isFinite(weightedCapital) ||
        weightedCapital <= 0 ||
        !Number.isFinite(startValue) ||
        !Number.isFinite(currentValue) ||
        startValue < 0 ||
        currentValue < 0
    )
        return unavailable('Period return unavailable');
    // An opening close is required, except a documented first funding on the first included day.
    if (
        !coverage.some(c => c.openingValuationDate) &&
        !flows.some(
            flow =>
                flow.date === performance.requested.from &&
                flow.kind === 'external' &&
                !flow.estimated &&
                flow.amount > 0
        )
    )
        return unavailable('Missing opening valuation');
    if (
        reasons.some(
            reason => !['estimated-flow', 'shortened-period', 'carried-valuation'].includes(reason)
        )
    )
        return unavailable('Missing valuations or investment changes');
    if (issues.some(issue => issue.reason !== 'overdue'))
        return unavailable('Missing or invalid valuations');
    if (issues.length) return unavailable('Update overdue valuations');
    if (years === 1 || gainPercent === -100) return available(gainPercent);
    const annualized = Math.expm1(Math.log1p(gainPercent / 100) / years) * 100;
    return Number.isFinite(annualized)
        ? available(annualized)
        : unavailable('Period return unavailable');
}

export function annualizedModifiedDietz(performance: PerformanceStats): number | null {
    return annualizedReturnDetails(performance).value;
}
