import { useMemo } from 'react';
import type { ValueEntry } from '../types';
import {
    calculatePerformance,
    type PerformanceQuality,
    type PerformanceReason,
} from '../utils/performance';
import { orderedSnapshots } from '../utils/snapshotOrder';

/** Snapshot display values use the same financial result as its period chart. */
export interface EnhancedSnapshot extends ValueEntry {
    cumInvested: number | null;
    periodGL: number | null;
    periodGLPercent: number | null;
    periodQuality: PerformanceQuality;
    periodReasons: PerformanceReason[];
    cumGL: number | null;
    roi: number | null;
    ytdGL: number | null;
    ytdROI: number | null;
    ytdQuality: PerformanceQuality;
    ytdReasons: PerformanceReason[];
    earlierSameDay: boolean;
    actualIndex: number;
}

export function useSnapshotHistory(
    valueHistory: ValueEntry[] | undefined,
    purchaseDate?: string
): EnhancedSnapshot[] {
    return useMemo(() => {
        if (!valueHistory?.length) return [];
        const history = orderedSnapshots(valueHistory);
        let previousDistinctDay: string | undefined;
        const enhanced = history.map((entry, index) => {
            const day = entry.date.slice(0, 10);
            const earlierSameDay = history[index + 1]?.date.slice(0, 10) === day;
            const previousDay = history[index - 1]?.date.slice(0, 10);
            if (previousDay && previousDay !== day) previousDistinctDay = previousDay;
            // Same-day records share the preceding close. The prefix retains each
            // movement up to this record and excludes any later same-day record.
            const scope = [
                {
                    id: 'asset',
                    purchaseDate: purchaseDate ?? history[0].date,
                    valueHistory: history.slice(0, index + 1),
                },
            ];
            const end = new Date(day);
            const start = previousDistinctDay
                ? new Date(Date.parse(previousDistinctDay) + 86400000)
                : end;
            const period = calculatePerformance(scope, start, end);
            const ytd = calculatePerformance(scope, new Date(day.slice(0, 4) + '-01-01'), end);
            return {
                ...entry,
                cumInvested: period.lifetimeGain === null ? null : period.currentInvested,
                periodGL: period.calculatedGain,
                periodGLPercent: period.gainPercent,
                periodQuality:
                    earlierSameDay && period.quality === 'measured' ? 'estimated' : period.quality,
                periodReasons: period.reasons,
                cumGL: period.lifetimeGain,
                roi: period.lifetimeReturn,
                ytdGL: ytd.calculatedGain,
                ytdROI: ytd.gainPercent,
                ytdQuality:
                    earlierSameDay && ytd.quality === 'measured' ? 'estimated' : ytd.quality,
                ytdReasons: ytd.reasons,
                earlierSameDay,
                actualIndex: index,
            };
        });
        return enhanced.reverse();
    }, [valueHistory, purchaseDate]);
}
