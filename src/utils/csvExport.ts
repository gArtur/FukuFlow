import type { ValueEntry } from '../types';
import { compareSnapshots } from './snapshotOrder';

/**
 * Sanitize a string for use in a filename
 */
function sanitizeFilename(str: string): string {
    return str.replace(/[\\/:*?"<>|]/g, '_');
}

/** Serialize source fields in canonical close order, independent of the displayed sort. */
export function snapshotsToCsv(snapshots: readonly ValueEntry[]): string {
    const headers = [
        'Date',
        'Value',
        'Investment Change',
        'Notes',
        'Flow Kind',
        'Opening Capital',
        'Transfer ID',
    ];

    // Sort chronologically for export (oldest first)
    const sortedSnapshots = [...snapshots].sort(compareSnapshots);

    const rows = sortedSnapshots.map(snapshot => [
        snapshot.date.slice(0, 10),
        snapshot.value.toString(),
        (snapshot.investmentChange || 0).toString(),
        `"${(snapshot.notes || '').replace(/"/g, '""')}"`,
        snapshot.flowKind ?? '',
        snapshot.openingCapital?.toString() ?? '',
        snapshot.transferId ?? '',
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

/** Export snapshots to a CSV file and trigger download. */
export function exportSnapshotsToCsv(
    snapshots: readonly ValueEntry[],
    assetName: string,
    ownerName: string = 'Unknown'
): void {
    const blob = new Blob([snapshotsToCsv(snapshots)], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);

    const dateStr = new Date().toISOString().split('T')[0];
    const sanitizedOwner = sanitizeFilename(ownerName);
    const sanitizedAsset = sanitizeFilename(assetName);
    link.download = `${dateStr} ${sanitizedOwner} - ${sanitizedAsset}.csv`;
    link.click();
}
