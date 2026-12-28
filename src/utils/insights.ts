import type { Asset, ValueEntry } from '../types';
import { isValuationCurrent } from './valuationFreshness';
import { formatFullMonthYear, reportDate, previousDay } from './dateUtils';
import {
    calculatePerformance,
    type PerformanceStats,
    type PerformanceQuality,
    type PerformanceReason,
} from './performance';
import { shiftPeriod, type Unit } from './dateRange';
import { orderedSnapshots } from './snapshotOrder';

export { units, monthsPerUnit, shiftPeriod, currentPeriod, type Unit } from './dateRange';

export function periodLabel(period: string, unit: Unit = 'Month') {
    const [year, month] = period.split('-');
    if (unit === 'Year') return year;
    if (unit === 'Quarter') return 'Q' + Math.ceil(Number(month) / 3) + ' ' + year;
    return formatFullMonthYear(period);
}

interface Metrics {
    opening: number | null;
    closing: number;
    net: number | null;
    result: number | null;
    change: number | null;
    periodReturn: number | null;
    quality: PerformanceQuality;
    reasons: PerformanceReason[];
    openingDate: string;
    closingDate: string;
    coverage: PerformanceStats['coverage'];
}
export interface AssetResult extends Metrics {
    asset: Asset;
    openingSnapshot?: ValueEntry;
    closingSnapshot: ValueEntry;
    estimated: boolean;
    valuationOverdue: boolean;
    openingValuationOverdue: boolean;
    closingValuationOverdue: boolean;
}
export interface Report extends Metrics {
    measured: boolean;
    missingAssets: Asset[];
    period: string;
    unit: Unit;
    assets: AssetResult[];
    ongoing: boolean;
    provisional: boolean;
    openingStatus: ValuationStatus;
    closingStatus: ValuationStatus;
}

interface ValuationStatus {
    updated: number;
    expected: number;
}

export function hasCompleteValuations(report: Report) {
    return (
        report.openingStatus.updated === report.openingStatus.expected &&
        report.closingStatus.updated === report.closingStatus.expected &&
        report.missingAssets.length === 0 &&
        !report.reasons.includes('incomplete-scope')
    );
}

export function isComparableReport(report: Report) {
    return (
        !report.ongoing &&
        report.measured &&
        report.periodReturn !== null &&
        hasCompleteValuations(report) &&
        report.reasons.every(reason => reason === 'carried-valuation')
    );
}

function countValuation(
    status: ValuationStatus,
    month: string,
    asset: Asset,
    snapshot: ValueEntry
) {
    status.expected++;
    const current = isValuationCurrent(snapshot.date, month, asset.valuationFrequency);
    if (current) status.updated++;
    return current;
}

function metrics(performance: PerformanceStats): Metrics {
    const {
        startValue,
        currentValue,
        calculatedGain,
        gainPercent,
        netFlow,
        quality,
        reasons,
        openingDate,
        closingDate,
        coverage,
    } = performance;
    const hasOpening =
        coverage.some(c => c.openingValuationDate) ||
        (calculatedGain !== null && !reasons.includes('missing-opening'));
    const hasClosing = coverage.some(c => c.closingValuationDate);
    return {
        opening: hasOpening ? startValue : null,
        closing: currentValue,
        net: hasClosing ? netFlow : null,
        result: calculatedGain,
        change:
            hasOpening && hasClosing && !reasons.includes('no-observations')
                ? currentValue - startValue
                : null,
        periodReturn: gainPercent,
        quality,
        reasons,
        openingDate,
        closingDate,
        coverage,
    };
}

export { reportDate } from './dateUtils';

export function createReportLookup(assets: Asset[], unit: Unit, today = reportDate()) {
    const cache = new Map<string, Report>();
    return (period: string) => {
        const existing = cache.get(period);
        if (existing) return existing;
        const report = buildReport(assets, period, unit, today);
        cache.set(period, report);
        return report;
    };
}

export function rankAssets(rows: AssetResult[], by: 'result' | 'periodReturn' = 'result') {
    return [...rows].sort((a, b) => {
        if (a[by] === null) return b[by] === null ? 0 : 1;
        if (b[by] === null) return -1;
        return b[by] - a[by];
    });
}

export function buildReport(
    assets: Asset[],
    period: string,
    unit: Unit = 'Month',
    today = reportDate()
): Report {
    const start = period + '-01';
    const end = previousDay(shiftPeriod(period, 1, unit) + '-01');
    const through = today < end ? today : end;
    const rows: AssetResult[] = [];
    const missingAssets: Asset[] = [];
    const ongoing = today >= start && today <= end;
    const openingStatus = { updated: 0, expected: 0 };
    const closingStatus = { updated: 0, expected: 0 };
    const openingMonth = shiftPeriod(period, -1);
    const closingMonth = through.slice(0, 7);
    const from = new Date(start);
    const to = new Date(through);
    const scope = assets.filter(asset =>
        asset.valueHistory.length
            ? asset.valueHistory.some(snapshot => snapshot.date.slice(0, 10) <= through)
            : asset.purchaseDate.slice(0, 10) <= through
    );
    for (const asset of scope) {
        const history = orderedSnapshots(asset.valueHistory).filter(
            snapshot => snapshot.date.slice(0, 10) <= through
        );
        const closingSnapshot = history.at(-1);
        const openingSnapshot = history
            .filter(snapshot => snapshot.date.slice(0, 10) < start)
            .at(-1);
        if (!closingSnapshot) {
            if (asset.purchaseDate.slice(0, 10) < start) openingStatus.expected++;
            closingStatus.expected++;
            missingAssets.push(asset);
            continue;
        }
        const performance = calculatePerformance([asset], from, to);
        const values = metrics(performance);
        const inactive = performance.coverage[0].inactive;
        const first = history[0];
        const knownFunding = first.flowKind === 'external' && (first.investmentChange ?? 0) > 0;
        const missingOpening =
            !openingSnapshot && asset.purchaseDate.slice(0, 10) < start && !knownFunding;
        if (missingOpening) openingStatus.expected++;
        const openingFresh =
            inactive ||
            (openingSnapshot
                ? countValuation(openingStatus, openingMonth, asset, openingSnapshot)
                : !missingOpening);
        const closingFresh =
            inactive || countValuation(closingStatus, closingMonth, asset, closingSnapshot);
        rows.push({
            asset,
            openingSnapshot,
            closingSnapshot,
            ...values,
            estimated: !openingFresh || !closingFresh || values.quality !== 'measured',
            valuationOverdue: !openingFresh || !closingFresh,
            openingValuationOverdue: !openingFresh,
            closingValuationOverdue: !closingFresh,
        });
    }
    const values = metrics(calculatePerformance(assets, from, to));
    const allInactive =
        values.opening === 0 &&
        values.closing === 0 &&
        rows.length > 0 &&
        missingAssets.length === 0 &&
        rows.every(row => row.coverage[0].inactive);
    const measured =
        allInactive ||
        rows.some(
            row => row.closingSnapshot.date.slice(0, 10) >= start && !row.coverage[0].inactive
        );
    const provisional =
        ongoing ||
        !rows.length ||
        openingStatus.updated < openingStatus.expected ||
        closingStatus.updated < closingStatus.expected ||
        (measured && !allInactive && values.quality !== 'measured');
    return {
        measured,
        missingAssets,
        period,
        unit,
        assets: rows,
        ongoing,
        provisional,
        openingStatus,
        closingStatus,
        ...values,
    };
}
