import type { Asset } from '../types';
import { generateMonthRange, getNextMonth, getPreviousMonth } from './dateUtils';
import { periodEnd } from './dateRange';
import {
    calculatePerformance,
    type PerformanceQuality,
    type PerformanceStats,
} from './performance';

export const monthlyRiskMethod =
    'Monthly Modified Dietz estimates, geometrically linked (estimated TWR)';

export interface MonthlyObservation {
    month: string;
    returnPercent: number | null;
    quality: PerformanceQuality;
    reason?: string;
}

export interface LinkedObservation {
    month: string;
    returnPercent: number;
    wealthIndex: number | null;
    drawdown: number;
}

export interface MonthlyRisk {
    observations: MonthlyObservation[];
    segments: LinkedObservation[][];
    expectedMonths: number;
    observationCount: number;
    coverage: 'complete' | 'partial' | 'unavailable';
    volatility: number | null;
    volatilityObservationCount: number;
    volatilityFrom?: string;
    volatilityTo?: string;
    maxDrawdown: number | null;
    bestMonth: number | null;
    worstMonth: number | null;
    partialBoundary: boolean;
}

function observeMonth(assets: Asset[], month: string): MonthlyObservation {
    const from = month + '-01';
    const to = periodEnd(from, 'Month');
    const performance = calculatePerformance(assets, new Date(from), new Date(to));
    const { gainPercent, startValue, currentValue, reasons, coverage, flows } = performance;
    const previousMonth = getPreviousMonth(month);
    function unavailable(reason: string): MonthlyObservation {
        return { month, returnPercent: null, quality: 'unavailable', reason };
    }
    if (
        gainPercent === null ||
        !Number.isFinite(gainPercent) ||
        gainPercent < -100 ||
        startValue < 0 ||
        currentValue < 0 ||
        reasons.includes('invalid-data')
    )
        return unavailable('No valid compounding basis or return');
    if (
        reasons.includes('shortened-period') ||
        reasons.includes('incomplete-scope') ||
        reasons.includes('missing-opening')
    )
        return unavailable('Incomplete opening or closing exposure');
    const covered = coverage.every(asset => {
        const assetFlows = flows.filter(flow => flow.assetId === asset.assetId);
        if (!asset.openingValuationDate && !asset.closingValuationDate) return true;
        // A previously liquidated holding with no movement contributes zero exposure.
        if (asset.openingValue === 0 && asset.closingValue === 0 && !assetFlows.length) return true;
        const knownFunding =
            !asset.openingValuationDate &&
            assetFlows.some(flow => flow.kind === 'external' && !flow.estimated && flow.amount > 0);
        return (
            (knownFunding || asset.openingValuationDate?.slice(0, 7) === previousMonth) &&
            asset.closingValuationDate?.slice(0, 7) === month &&
            asset.observedInPeriod
        );
    });
    if (!covered) return unavailable('Missing valuation in the opening or closing month');
    return { month, returnPercent: gainPercent, quality: performance.quality };
}

/** Full calendar months only. Missing observations and total loss end a linked path. */
export function calculateMonthlyRisk(assets: Asset[], performance: PerformanceStats): MonthlyRisk {
    const first = getNextMonth(performance.openingDate.slice(0, 7));
    const last = performance.closingDate.slice(0, 7);
    const lastComplete =
        performance.closingDate === periodEnd(last + '-01', 'Month')
            ? last
            : getPreviousMonth(last);
    const partialBoundary =
        performance.openingDate !== periodEnd(performance.openingDate, 'Month') ||
        last !== lastComplete;
    const observations = generateMonthRange(first, lastComplete).map(month =>
        observeMonth(assets, month)
    );
    const segments: LinkedObservation[][] = [];
    let segment: LinkedObservation[] = [];
    let logWealth = 0;
    let logPeak = 0;
    for (const observation of observations) {
        const rate = observation.returnPercent;
        if (rate === null || !segment.length) {
            segment = [];
            logWealth = 0;
            logPeak = 0;
            if (rate === null) continue;
            segments.push(segment);
        }
        logWealth += Math.log1p(rate / 100);
        logPeak = Math.max(logPeak, logWealth);
        const wealthIndex = Math.exp(logWealth);
        const drawdown = Math.expm1(logWealth - logPeak) * 100;
        segment.push({
            month: observation.month,
            returnPercent: rate,
            wealthIndex: Number.isFinite(wealthIndex) ? wealthIndex : null,
            drawdown,
        });
        if (rate === -100 || wealthIndex === 0) segment = [];
    }
    const valid = segments.flat();
    // Use the longest contiguous segment for volatility, favour the most recent on ties.
    const volatilitySegment = segments.reduce<LinkedObservation[]>(
        (longest, candidate) => (candidate.length >= longest.length ? candidate : longest),
        []
    );
    const n = volatilitySegment.length;
    const mean =
        n > 0 ? volatilitySegment.reduce((sum, point) => sum + point.returnPercent / n, 0) : 0;
    const deviation =
        n >= 2
            ? Math.sqrt(
                  volatilitySegment.reduce(
                      (sum, point) => sum + (point.returnPercent - mean) ** 2 / (n - 1),
                      0
                  )
              )
            : null;
    const coverage = !valid.length
        ? 'unavailable'
        : valid.length !== observations.length || segments.length > 1 || partialBoundary
          ? 'partial'
          : 'complete';
    return {
        observations,
        segments,
        expectedMonths: observations.length,
        observationCount: valid.length,
        coverage,
        volatility: deviation !== null && Number.isFinite(deviation) ? deviation : null,
        volatilityObservationCount: n,
        volatilityFrom: volatilitySegment[0]?.month,
        volatilityTo: volatilitySegment.at(-1)?.month,
        maxDrawdown: valid.length ? Math.min(...valid.map(point => point.drawdown)) : null,
        bestMonth: valid.length ? Math.max(...valid.map(point => point.returnPercent)) : null,
        worstMonth: valid.length ? Math.min(...valid.map(point => point.returnPercent)) : null,
        partialBoundary,
    };
}

export function monthlyRiskCoverageLabel(risk: MonthlyRisk) {
    return `${risk.observationCount}/${risk.expectedMonths} full months · ${risk.coverage} coverage${risk.segments.length > 1 ? ` · ${risk.segments.length} separate segments` : ''}`;
}

export function volatilityCoverageLabel(risk: MonthlyRisk) {
    return risk.volatilityObservationCount >= 2
        ? `${risk.volatilityObservationCount} linked monthly observations (${risk.volatilityFrom} – ${risk.volatilityTo}) · sample SD`
        : 'At least two contiguous monthly observations required';
}
