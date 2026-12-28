import type { SnapshotInput, ValueEntry } from '../types';

export type ParsedSnapshot = SnapshotInput;

/**
 * Build a UTC-anchored Date from Y/M/D parts, or null if the calendar date is
 * invalid. Anchoring to UTC midnight keeps `toISOString()` on the same calendar
 * day regardless of the runner's timezone.
 */
function utcDate(year: string, month: string, day: string): Date | null {
    const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00.000Z`;
    const date = new Date(iso);
    return !Number.isFinite(date.getTime()) || date.toISOString() !== iso ? null : date;
}

/**
 * Parse a flexible date string into a Date, or null if unparseable.
 * Supports ISO (YYYY-MM-DD), DD/MM/YYYY and DD-MM-YYYY. Parsing is explicit
 * (not locale-dependent) and UTC-anchored so a calendar date round-trips.
 */
function parseDateFlexible(dateStr: string): Date | null {
    if (!dateStr || !dateStr.trim()) return null;

    const cleaned = dateStr.trim();

    // ISO date (YYYY-MM-DD), optionally with a time component.
    const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
        const [, year, month, day] = isoMatch;
        const date = utcDate(year, month, day);
        if (date) return date;
    }

    // DD/MM/YYYY or DD-MM-YYYY
    const ddmmyyyyMatch = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (ddmmyyyyMatch) {
        const [, day, month, year] = ddmmyyyyMatch;
        const date = utcDate(year, month, day);
        if (date) return date;
    }

    return null;
}

/**
 * Parse CSV text into snapshot rows. Pure function (no DOM / network).
 *
 * Columns: Date, Value, Invested (investmentChange), Notes. An optional header
 * row is detected when the first line contains "date".
 *
 * Rows with unparseable dates or non-finite valuations are dropped. Zero and negative valuations are valid historical facts. Legacy fields remain unclassified.
 */
export function parseSnapshotCsv(text: string): ParsedSnapshot[] {
    const records: string[][] = [];
    let columns: string[] = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < text.length; index++) {
        const char = text[index];
        if (char === '"') {
            if (quoted && text[index + 1] === '"') {
                value += '"';
                index++;
            } else quoted = !quoted;
        } else if (char === ',' && !quoted) {
            columns.push(value.trim());
            value = '';
        } else if (char === '\n' && !quoted) {
            records.push([...columns, value.trim()]);
            columns = [];
            value = '';
        } else value += char;
    }
    if (quoted) throw new Error('Check the CSV file for a missing closing quotation mark');
    records.push([...columns, value.trim()]);
    const hasHeader = records[0]?.[0].toLowerCase() === 'date';
    const extended = hasHeader && records[0][4]?.toLowerCase() === 'flow kind';
    const snapshots: SnapshotInput[] = [];
    for (const row of hasHeader ? records.slice(1) : records) {
        const [
            dateStr,
            valueStr,
            investmentChangeStr,
            notes,
            flowKind,
            openingCapital,
            transferId,
        ] = row;
        const date = parseDateFlexible(dateStr);
        const parsedValue = valueStr?.trim() ? Number(valueStr) : NaN;
        if (!date || !Number.isFinite(parsedValue)) continue;
        const flow = investmentChangeStr?.trim() ? Number(investmentChangeStr) : 0;
        if (!Number.isFinite(flow)) throw new Error('Invalid Investment Change');
        const snapshot: SnapshotInput = {
            date: date.toISOString(),
            value: parsedValue,
            investmentChange: flow,
            notes: extended ? (notes ?? '') : row.slice(3).join(','),
        };
        if (extended) {
            if (flowKind && !['opening', 'external', 'transfer'].includes(flowKind))
                throw new Error(
                    'Check the Snapshot type in the CSV file. Use opening balance (opening), investment change (external), or transfer.'
                );
            if (flowKind) snapshot.flowKind = flowKind as ValueEntry['flowKind'];
            if (flowKind === 'opening') {
                if (openingCapital && !Number.isFinite(Number(openingCapital)))
                    throw new Error('Invalid opening capital');
                snapshot.openingCapital = openingCapital ? Number(openingCapital) : null;
            }
            if (transferId) snapshot.transferId = transferId;
        }
        snapshots.push(snapshot);
    }
    return snapshots;
}
