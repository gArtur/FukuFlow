import type { Asset, TimeRange } from '../types';
import { getDateRangeFromTimeRange, reportDate, previousDay } from './dateUtils';
import { shiftPeriod, type Unit } from './insights';

export const presets = ['YTD', '6M', '1Y', '2Y', '5Y', 'MAX'] as const;
export type Preset = (typeof presets)[number];
export type RangeUnit = 'Day' | Unit;
export type DateRange = { from: string; to: string };
export type DateSelection = DateRange & { preset: TimeRange };

export function historyStart(assets: Asset[]) {
    return assets.reduce(
        (first, asset) =>
            asset.valueHistory.reduce(
                (date, entry) => (entry.date < date ? entry.date : date),
                first
            ),
        reportDate()
    );
}

export function periodStart(date: string, unit: RangeUnit) {
    return unit === 'Day' ? date : shiftPeriod(date.slice(0, 7), 0, unit) + '-01';
}

export function periodEnd(date: string, unit: RangeUnit) {
    return unit === 'Day' ? date : previousDay(shiftPeriod(date.slice(0, 7), 1, unit) + '-01');
}

export function resolveRange(
    preset: Preset,
    bounds: DateRange,
    unit: RangeUnit,
    anchor = bounds.to
): DateRange {
    const to = periodEnd(anchor, unit);
    if (preset === 'MAX')
        return { from: periodStart(bounds.from, unit), to: periodEnd(bounds.to, unit) };
    if (unit === 'Day') {
        const { startDate } = getDateRangeFromTimeRange(preset);
        return { from: startDate.toISOString().slice(0, 10), to: anchor };
    }
    const width = { Month: 1, Quarter: 3, Year: 12 }[unit];
    const months = { '6M': 6, '1Y': 12, '2Y': 24, '5Y': 60 };
    const initial =
        preset === 'YTD'
            ? anchor.slice(0, 4) + '-01-01'
            : shiftPeriod(anchor.slice(0, 7), 1 - Math.ceil(months[preset] / width), unit) + '-01';
    const from = periodStart(bounds.from, unit);
    return { from: initial < from ? from : initial, to };
}

export function normalizeRange(range: DateRange, bounds: DateRange, unit: RangeUnit): DateRange {
    const min = periodStart(bounds.from, unit);
    const max = periodEnd(bounds.to, unit);
    const clamp = (date: string) => (date < min ? min : date > max ? max : date);
    return { from: periodStart(clamp(range.from), unit), to: periodEnd(clamp(range.to), unit) };
}
