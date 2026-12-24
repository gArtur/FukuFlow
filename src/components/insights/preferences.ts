import { shiftPeriod, units, type Unit } from '../../utils/insights';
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
    range: number;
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
    range: 12,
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
            ![0, 6, 12, 24].includes(saved.range) ||
            !['currency', 'percent'].includes(saved.ranking) ||
            ![1, 2, 3].includes(saved.limit)
        )
            return defaults;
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
