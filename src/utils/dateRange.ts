import type { Asset, TimeRange } from '../types';
import {
    getDateRangeFromTimeRange,
    reportDate,
    previousDay,
    presets,
    presetMonths,
    isDateOnly,
} from './dateUtils';
export { presets };
export const units = ['Month', 'Quarter', 'Year'] as const;
export type Unit = (typeof units)[number];
export const monthsPerUnit: Record<Unit, number> = { Month: 1, Quarter: 3, Year: 12 };

export function shiftPeriod(period: string, delta: number, unit: Unit = 'Month') {
    const [year, month] = period.split('-').map(Number);
    const width = monthsPerUnit[unit];
    const date = new Date(0);
    date.setUTCFullYear(year, (Math.floor((month - 1) / width) + delta) * width, 1);
    return date.toISOString().slice(0, 7);
}

export function currentPeriod(unit: Unit = 'Month', today = reportDate()) {
    return shiftPeriod(today.slice(0, 7), 0, unit);
}

export type Preset = (typeof presets)[number];
export type RangeUnit = 'Day' | Unit;
export type DateRange = { from: string; to: string };
export type DateSelection = DateRange & { preset: TimeRange };

export function historyStart(assets: Asset[], today = reportDate()) {
    return assets.reduce(
        (first, asset) =>
            asset.valueHistory.reduce((date, entry) => {
                const day = entry.date.slice(0, 10);
                return isDateOnly(day) && day < date ? day : date;
            }, first),
        today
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
        const { startDate } = getDateRangeFromTimeRange(preset, undefined, undefined, anchor);
        return { from: startDate.toISOString().slice(0, 10), to: anchor };
    }
    const width = monthsPerUnit[unit];
    const initial =
        preset === 'YTD'
            ? anchor.slice(0, 4) + '-01-01'
            : shiftPeriod(anchor.slice(0, 7), 1 - Math.ceil(presetMonths[preset] / width), unit) +
              '-01';
    const from = periodStart(bounds.from, unit);
    return { from: initial < from ? from : initial, to };
}

export function portfolioRange(
    assets: Asset[],
    preset: TimeRange,
    from?: string,
    to?: string,
    today = reportDate()
): DateRange {
    const bounds = { from: historyStart(assets, today), to: today };
    if (preset === 'Custom' && isDateOnly(from)) {
        const end = isDateOnly(to) ? to : today;
        if (from <= end && end <= today) return { from, to: end };
    }
    return resolveRange(preset === 'Custom' ? 'MAX' : preset, bounds, 'Day');
}

/** Custom eligibility cannot depend on the previously selected preset or owner. */
export function calendarBounds(assets: Asset[], today: string, selection?: DateRange): DateRange {
    const fiveYears = resolveRange('5Y', { from: today, to: today }, 'Day').from;
    const history = historyStart(assets, today);
    return { from: [history, fiveYears, selection?.from ?? today].sort()[0], to: today };
}

export function normalizeRange(range: DateRange, bounds: DateRange, unit: RangeUnit): DateRange {
    const min = periodStart(bounds.from, unit);
    const max = periodEnd(bounds.to, unit);
    const clamp = (date: string) => (date < min ? min : date > max ? max : date);
    return { from: periodStart(clamp(range.from), unit), to: periodEnd(clamp(range.to), unit) };
}
