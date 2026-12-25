import { shiftPeriod, units, type Unit } from '../../utils/insights';
import { presets, type DateRange } from '../../utils/dateRange';
import type { TimeRange } from '../../types';
import type { HistoryView, Metric } from './Trends';
import type { RankingUnit } from './Ranking';

export interface Preferences {
    unit: Unit;
    offset: number;
    display: 'Summary' | 'Waterfall';
    compare: boolean;
    pinned: string | null;
    view: HistoryView;
    metric: Metric;
    pair: boolean;
    range: TimeRange;
    customRange?: DateRange;
    ranking: RankingUnit;
    limit: number;
}

export const defaults: Preferences = {
    unit: 'Month',
    offset: 1,
    display: 'Summary',
    compare: false,
    pinned: null,
    view: 'Chart',
    metric: 'result',
    pair: false,
    range: '1Y',
    ranking: 'currency',
    limit: 3,
};

const key = 'fukuflow-insights-v1';

export function loadPreferences(): Preferences {
    try {
        const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (
            !saved ||
            !units.includes(saved.unit) ||
            !Number.isSafeInteger(saved.offset) ||
            saved.offset < 0 ||
            !['Summary', 'Waterfall'].includes(saved.display) ||
            typeof saved.compare !== 'boolean' ||
            !['Chart', 'Table', 'Heatmap'].includes(saved.view) ||
            !['result', 'net', 'change', 'periodReturn'].includes(saved.metric) ||
            typeof saved.pair !== 'boolean' ||
            !['currency', 'percent'].includes(saved.ranking) ||
            ![1, 2, 3].includes(saved.limit)
        )
            return defaults;
        const legacy: Record<Unit, Record<number, TimeRange>> = {
            Month: { 0: 'MAX', 6: '6M', 12: '1Y', 24: '2Y' },
            Quarter: { 0: 'MAX', 6: '2Y', 12: '5Y', 24: 'MAX' },
            Year: { 0: 'MAX', 6: '5Y', 12: 'MAX', 24: 'MAX' },
        };
        if (typeof saved.range === 'number')
            saved.range = legacy[saved.unit as Unit][saved.range] ?? defaults.range;
        if (![...presets, 'Custom'].includes(saved.range)) saved.range = defaults.range;
        if (
            saved.range === 'Custom' &&
            (!saved.customRange ||
                !/^\d{4}-\d{2}-\d{2}$/.test(saved.customRange.from) ||
                !/^\d{4}-\d{2}-\d{2}$/.test(saved.customRange.to) ||
                !Number.isFinite(Date.parse(saved.customRange.from)) ||
                !Number.isFinite(Date.parse(saved.customRange.to)) ||
                saved.customRange.from > saved.customRange.to)
        )
            saved.range = defaults.range;
        if (saved.unit === 'Year' && saved.range === '6M') saved.range = '1Y';
        delete saved.personId;
        const pin = saved.pinned;
        saved.pinned =
            typeof pin === 'string' &&
            /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(pin) &&
            shiftPeriod(pin, 0, saved.unit) === pin
                ? pin
                : null;
        return saved;
    } catch {
        return defaults;
    }
}

export function savePreferences(preferences: Preferences) {
    localStorage.setItem(key, JSON.stringify(preferences));
}
