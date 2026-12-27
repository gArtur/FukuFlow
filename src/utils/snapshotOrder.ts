import type { ValueEntry } from '../types';
import { isDateOnly } from './dateUtils';

/** Snapshot close ordering uses the recorded calendar day, then persistent id. */
export function compareSnapshots(a: ValueEntry, b: ValueEntry): number {
    return a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) || (a.id ?? 0) - (b.id ?? 0);
}

export function orderedSnapshots(history: readonly ValueEntry[]): ValueEntry[] {
    return history
        .filter(snapshot => isDateOnly(snapshot.date.slice(0, 10)))
        .sort(compareSnapshots);
}
