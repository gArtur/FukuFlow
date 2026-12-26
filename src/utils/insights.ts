import type { Asset, ValueEntry, ValuationFrequency } from '../types';
import { formatFullMonthYear, reportDate, previousDay } from './dateUtils';
import { lacksOpeningBasis, modifiedDietz } from './performance';
import { shiftPeriod, type Unit } from './dateRange';
import { capitalChangeForSnapshot } from './scopeFlows';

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
    net: number;
    result: number | null;
    change: number | null;
    periodReturn: number | null;
}
export interface AssetResult extends Metrics {
    asset: Asset;
    openingSnapshot?: ValueEntry;
    closingSnapshot: ValueEntry;
    estimated: boolean;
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

const intervalMonths: Record<ValuationFrequency, number> = {
    monthly: 1,
    quarterly: 3,
    semiannual: 6,
    annual: 12,
};

function countValuation(
    status: ValuationStatus,
    month: string,
    asset: Asset,
    snapshot: ValueEntry
) {
    status.expected++;
    const interval = intervalMonths[asset.valuationFrequency ?? 'monthly'];
    const current = snapshot.date.slice(0, 7) >= shiftPeriod(month, 1 - interval);
    if (current) status.updated++;
    return current;
}

function metrics(
    opening: number | null,
    closing: number,
    net: number,
    start: string,
    end: string,
    flows: { date: string; amount: number }[]
): Metrics {
    if (opening === null)
        return { opening, closing, net, change: null, result: null, periodReturn: null };
    const change = closing - opening;
    // Use the same daily weights while the remaining report fields migrate in #83.
    const periodReturn = modifiedDietz(
        opening,
        closing,
        previousDay(start),
        end,
        flows
    ).gainPercent;
    return { opening, closing, net, change, result: change - net, periodReturn };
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
    return [...rows].sort((a, b) => (b[by] ?? -Infinity) - (a[by] ?? -Infinity));
}

export function buildReport(
    assets: Asset[],
    period: string,
    unit: Unit = 'Month',
    today = reportDate()
): Report {
    const start = period + '-01';
    const next = shiftPeriod(period, 1, unit) + '-01';
    const end = previousDay(next);
    const through = today < end ? today : end;
    const rows: AssetResult[] = [];
    const missingAssets: Asset[] = [];
    const ongoing = today >= start && today <= end;
    const openingStatus = { updated: 0, expected: 0 };
    const closingStatus = { updated: 0, expected: 0 };
    const openingMonth = shiftPeriod(period, -1);
    const closingMonth = through.slice(0, 7);
    let missingBasis = false;
    const allFlows: { date: string; amount: number }[] = [];
    let opening = 0,
        closing = 0,
        net = 0;
    for (const asset of assets) {
        let openingSnapshot: ValueEntry | undefined;
        let closingSnapshot: ValueEntry | undefined;
        let first: ValueEntry | undefined;
        let flow = 0;
        const datedFlows: { date: string; amount: number }[] = [];
        for (const snapshot of asset.valueHistory) {
            const date = snapshot.date.slice(0, 10);
            if (date > through) continue;
            if (!first || isLatest(first, snapshot)) first = snapshot;
            if (date >= start) {
                const amount = capitalChangeForSnapshot(snapshot);
                flow += amount;
                datedFlows.push({ date, amount });
            } else if (isLatest(snapshot, openingSnapshot)) openingSnapshot = snapshot;
            if (isLatest(snapshot, closingSnapshot)) closingSnapshot = snapshot;
        }
        // Until the first Snapshot, purchaseDate is the only evidence of eligibility.
        if (!closingSnapshot) {
            if (asset.valueHistory.length) continue;
            if (asset.purchaseDate.slice(0, 10) < start) openingStatus.expected++;
            if (asset.purchaseDate.slice(0, 10) <= through) {
                closingStatus.expected++;
                missingAssets.push(asset);
            }
            continue;
        }
        // A non-zero initial valuation without a contribution has no known cost basis.
        const unknownOpening = !openingSnapshot && first && lacksOpeningBasis(first);
        if (unknownOpening) {
            openingStatus.expected++;
            missingBasis = true;
        }
        const openingFresh = openingSnapshot
            ? countValuation(openingStatus, openingMonth, asset, openingSnapshot)
            : !unknownOpening;
        const closingFresh = countValuation(closingStatus, closingMonth, asset, closingSnapshot);
        const initial = openingSnapshot?.value ?? 0;
        const measured = closingSnapshot.date.slice(0, 10) >= start;
        const values = metrics(
            unknownOpening ? null : initial,
            closingSnapshot.value,
            flow,
            start,
            through,
            datedFlows
        );
        rows.push({
            asset,
            estimated: !openingFresh || !closingFresh,
            openingSnapshot,
            closingSnapshot,
            ...values,
            periodReturn: measured ? values.periodReturn : null,
        });
        opening += initial;
        closing += closingSnapshot.value;
        net += flow;
        allFlows.push(...datedFlows);
    }
    const provisional =
        ongoing ||
        !rows.length ||
        openingStatus.updated < openingStatus.expected ||
        closingStatus.updated < closingStatus.expected;
    const measured = rows.some(row => row.closingSnapshot.date.slice(0, 10) >= start);
    const values = metrics(missingBasis ? null : opening, closing, net, start, through, allFlows);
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
        periodReturn: measured ? values.periodReturn : null,
    };
}

function isLatest(candidate: ValueEntry, current?: ValueEntry) {
    if (!current) return true;
    const order = candidate.date.slice(0, 10).localeCompare(current.date.slice(0, 10));
    return order > 0 || (order === 0 && (candidate.id ?? 0) >= (current.id ?? 0));
}
