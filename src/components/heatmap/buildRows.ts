import type { Asset } from '../../types';
import { heatmapCoverage, monthCell, monthRangePerformance } from '../../utils/heatmapLogic';
import { reportDate } from '../../utils/dateUtils';
import type { HeatmapRow } from './types';
import type { PerformanceStats } from '../../utils/performance';
import { calculateMonthlyRisk, type MonthlyRisk } from '../../utils/performanceRisk';

function buildRow(
    assets: Asset[],
    visibleMonths: string[],
    identity: Pick<HeatmapRow, 'id' | 'name' | 'category' | 'ownerName'>,
    today: string,
    total: PerformanceStats = monthRangePerformance(assets, visibleMonths, today)
): HeatmapRow {
    return {
        ...identity,
        cells: visibleMonths.map(month => monthCell(assets, month, today)),
        totalChange: total.calculatedGain,
        totalChangePercent: total.gainPercent,
        startValue: total.startValue,
        endValue: total.currentValue,
        ...heatmapCoverage(total),
    };
}

export function buildAssetHeatmapRow(
    asset: Asset,
    visibleMonths: string[],
    ownerName: string,
    today = reportDate()
): HeatmapRow {
    return buildRow(
        [asset],
        visibleMonths,
        { id: asset.id, name: asset.name, category: asset.category, ownerName },
        today
    );
}

/** Compute aggregate values and dated scope flows together before computing a return. */
export function buildPortfolioHeatmapRow(
    assets: Asset[],
    visibleMonths: string[],
    today = reportDate()
): HeatmapRow & { risk: MonthlyRisk } {
    const total: PerformanceStats = monthRangePerformance(assets, visibleMonths, today);
    const row = buildRow(
        assets,
        visibleMonths,
        {
            id: 'portfolio-total',
            name: 'TOTAL PORTFOLIO',
            category: 'Total',
            ownerName: 'Portfolio',
        },
        today,
        total
    );
    return { ...row, risk: calculateMonthlyRisk(assets, total) };
}
