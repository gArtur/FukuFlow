import type { EnhancedSnapshot } from '../hooks/useSnapshotHistory';
import type { SortDirection } from './assetSort';
import { compareSnapshots } from './snapshotOrder';

export type { SortDirection } from './assetSort';

export type SnapshotSortColumn = 'date' | 'value' | 'invested' | 'periodGL' | 'ytd' | 'cumulative';

const ACCESSOR: Record<
    Exclude<SnapshotSortColumn, 'date'>,
    (s: EnhancedSnapshot) => number | null
> = {
    value: s => s.value,
    invested: s => s.cumInvested,
    periodGL: s => s.periodGLPercent,
    ytd: s => s.ytdROI,
    cumulative: s => s.roi,
};

/** Returns a new array sorted by the given column/direction. Does not mutate input. */
export function sortSnapshots(
    rows: EnhancedSnapshot[],
    column: SnapshotSortColumn,
    direction: SortDirection
): EnhancedSnapshot[] {
    const factor = direction === 'asc' ? 1 : -1;
    if (column === 'date') return [...rows].sort((a, b) => compareSnapshots(a, b) * factor);
    const accessor = ACCESSOR[column];
    return [...rows].sort((a, b) => {
        const av = accessor(a);
        const bv = accessor(b);
        if (av === null || bv === null) return Number(av === null) - Number(bv === null);
        return (av - bv) * factor;
    });
}
