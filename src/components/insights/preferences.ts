import type { Person } from '../../types';
import { units, type Unit } from '../../utils/insights';
import type { HistoryView, Metric } from './Trends';
import type { RankingUnit } from './Ranking';

export interface Preferences {
    unit: Unit;
    offset: number;
    personId: string;
    display: 'Summary' | 'Waterfall';
    compare: boolean;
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
    personId: 'all',
    display: 'Summary',
    compare: false,
    view: 'Chart',
    metric: 'result',
    pair: false,
    range: 12,
    ranking: 'currency',
    limit: 3,
};

const key = 'fukuflow-insights-v1';

export function loadPreferences(persons: Person[], defaultFilter: string): Preferences {
    const initial = {
        ...defaults,
        personId: persons.some(p => p.id === defaultFilter) ? defaultFilter : 'all',
    };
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
            return initial;
        return {
            ...saved,
            personId: persons.some(p => p.id === saved.personId) ? saved.personId : 'all',
        };
    } catch {
        return initial;
    }
}

export function savePreferences(preferences: Preferences) {
    localStorage.setItem(key, JSON.stringify(preferences));
}
