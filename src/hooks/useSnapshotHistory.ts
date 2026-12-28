import { useMemo } from 'react';
import type { ValueEntry } from '../types';
import {
    calculatePerformance,
    type PerformanceQuality,
    type PerformanceReason,
} from '../utils/performance';
import { orderedSnapshots } from '../utils/snapshotOrder';
import { calculateSnapshotPeriod } from '../utils/previewSnapshot';

/** Snapshot display values use the shared snapshot period and calendar performance results. */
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
        const enhanced = history.map((entry, index) => {
            const day = entry.date.slice(0, 10);
            const earlierSameDay = history[index + 1]?.date.slice(0, 10) === day;
            const asset = { id: 'asset', purchaseDate: purchaseDate ?? history[0].date };
            const preceding = history.slice(0, index);
            const scope = [{ ...asset, valueHistory: [...preceding, entry] }];
            const end = new Date(day);
            const period = calculateSnapshotPeriod(asset, preceding, entry);
            const ytd = calculatePerformance(scope, new Date(day.slice(0, 4) + '-01-01'), end);
            return {
                ...entry,
                cumInvested: ytd.lifetimeGain === null ? null : ytd.currentInvested,
                periodGL: period.calculatedGain,
                periodGLPercent: period.gainPercent,
                periodQuality:
                    earlierSameDay && period.quality === 'measured' ? 'estimated' : period.quality,
                periodReasons: period.reasons,
                cumGL: ytd.lifetimeGain,
                roi: ytd.lifetimeReturn,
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
