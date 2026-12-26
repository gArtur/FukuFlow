import type { Asset } from '../types';
import { generateMonthRange, reportDate } from './dateUtils';
import { periodEnd } from './dateRange';
import { calculatePerformance, type PerformanceStats } from './performance';

function monthEnd(month: string, today: string) {
    const end = periodEnd(month + '-01', 'Month');
    return end > today ? today : end;
}

/** Calculate the inclusive calendar month (or active partial month) using the common engine. */
export function monthPerformance(assets: Asset[], month: string, today = reportDate()) {
    return calculatePerformance(assets, new Date(month + '-01'), new Date(monthEnd(month, today)));
}

export function monthRangePerformance(assets: Asset[], months: string[], today = reportDate()) {
    const first = months[0] ?? today.slice(0, 7);
    const last = months.at(-1) ?? first;
    return calculatePerformance(assets, new Date(first + '-01'), new Date(monthEnd(last, today)));
}

export function heatmapCoverage(performance: PerformanceStats) {
    return {
        quality: performance.quality,
        reasons: performance.reasons,
        openingValuationDate: performance.history[0]?.earliestValuationDate,
        closingValuationDate: performance.history.at(-1)?.earliestValuationDate,
    };
}

export function monthCell(assets: Asset[], month: string, today = reportDate()) {
    const performance = monthPerformance(assets, month, today);
    const exists = performance.coverage.some(c => c.closingValuationDate !== undefined);
    const hasData = assets.some(asset =>
        asset.valueHistory.some(
            snapshot => snapshot.date.slice(0, 7) === month && snapshot.date.slice(0, 10) <= today
        )
    );
    return {
        month,
        value: performance.currentValue,
        previousValue: performance.startValue,
        change: performance.calculatedGain,
        changePercent: performance.gainPercent,
        hasData,
        exists,
        isInception:
            hasData &&
            performance.reasons.includes('shortened-period') &&
            performance.calculatedGain === null,
        monthlyFlow: performance.netFlow,
        ...heatmapCoverage(performance),
    };
}

export interface HeatmapCell extends ReturnType<typeof monthCell> {
    changeValue: number | null;
}

export interface HeatmapYearRow extends ReturnType<typeof heatmapCoverage> {
    year: number;
    cells: (HeatmapCell | null)[];
    totalReturn: number | null;
    startValue: number;
    endValue: number;
    totalChange: number | null;
}

export function calculateHeatmapData(asset: Asset, today = reportDate()): HeatmapYearRow[] {
    const start = asset.valueHistory.map(snapshot => snapshot.date.slice(0, 7)).sort()[0];
    const end = today.slice(0, 7);
    if (!start || start > end) return [];
    const years: HeatmapYearRow[] = [];
    for (let year = Number(end.slice(0, 4)); year >= Number(start.slice(0, 4)); year--) {
        const firstMonth = start > year + '-01' ? start : year + '-01';
        const lastMonth = end < year + '-12' ? end : year + '-12';
        const months = generateMonthRange(firstMonth, lastMonth);
        const cells = Array.from({ length: 12 }, (_, index) => {
            const month = year + '-' + String(index + 1).padStart(2, '0');
            if (month < firstMonth || month > lastMonth) return null;
            const cell = monthCell([asset], month, today);
            return { ...cell, changeValue: cell.change };
        });
        const total = monthRangePerformance([asset], months, today);
        if (
            total.startValue === 0 &&
            total.currentValue === 0 &&
            !cells.some(cell => cell?.hasData)
        )
            continue;
        years.push({
            year,
            cells,
            totalReturn: total.gainPercent,
            startValue: total.startValue,
            endValue: total.currentValue,
            totalChange: total.calculatedGain,
            ...heatmapCoverage(total),
        });
    }
    return years;
}
