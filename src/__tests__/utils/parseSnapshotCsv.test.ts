import { describe, it, expect } from 'vitest';
import { parseSnapshotCsv } from '../../utils/parseSnapshotCsv';
import { snapshotsToCsv } from '../../utils/csvExport';

describe('parseSnapshotCsv', () => {
    it('round-trips the closing valuation and dated changes for out-of-timestamp-order same-day snapshots', () => {
        const history = [
            {
                id: 2,
                date: '2025-06-30T08:00:00Z',
                value: 120,
                investmentChange: 5,
                flowKind: 'external' as const,
                notes: 'Closing, "second"',
            },
            {
                id: 1,
                date: '2025-06-30T12:00:00Z',
                value: 100,
                openingCapital: 80,
                investmentChange: 0,
                flowKind: 'opening' as const,
                notes: 'Opening',
            },
        ];
        const restored = parseSnapshotCsv(snapshotsToCsv(history));
        expect(restored).toMatchObject([
            {
                date: '2025-06-30T00:00:00.000Z',
                value: 100,
                investmentChange: 0,
                openingCapital: 80,
                flowKind: 'opening',
                notes: 'Opening',
            },
            {
                date: '2025-06-30T00:00:00.000Z',
                value: 120,
                investmentChange: 5,
                flowKind: 'external',
                notes: 'Closing, "second"',
            },
        ]);
    });
    it('parses a header row and ISO dates', () => {
        const csv = ['Date,Value,Invested,Notes', '2024-01-15,10000,5000,Initial deposit'].join(
            '\n'
        );
        const rows = parseSnapshotCsv(csv);
        expect(rows).toHaveLength(1);
        expect(rows[0].value).toBe(10000);
        expect(rows[0].investmentChange).toBe(5000);
        expect(rows[0].notes).toBe('Initial deposit');
        expect(rows[0].date.startsWith('2024-01-15')).toBe(true);
    });

    it('parses DD/MM/YYYY dates', () => {
        const rows = parseSnapshotCsv('15/02/2024,10500,0,Monthly update');
        expect(rows).toHaveLength(1);
        expect(rows[0].date.startsWith('2024-02-15')).toBe(true);
    });

    it('handles quoted fields containing commas', () => {
        const rows = parseSnapshotCsv('2024-03-15,11000,1000,"Added funds, again"');
        expect(rows).toHaveLength(1);
        expect(rows[0].notes).toBe('Added funds, again');
    });

    it('preserves zero and negative legacy valuations including a full withdrawal', () => {
        const csv = [
            '2024-01-31,100,100,Opening',
            '2024-02-29,0,-120,Full withdrawal',
            '2024-03-31,-5,0,Negative valuation',
        ].join('\n');
        expect(parseSnapshotCsv(csv)).toMatchObject([
            { value: 100, investmentChange: 100, notes: 'Opening' },
            { value: 0, investmentChange: -120, notes: 'Full withdrawal' },
            { value: -5, investmentChange: 0, notes: 'Negative valuation' },
        ]);
    });

    it('drops rows with an unparseable date', () => {
        const csv = ['not-a-date,100,0,bad', '2024-03-01,200,0,good'].join('\n');
        const rows = parseSnapshotCsv(csv);
        expect(rows).toHaveLength(1);
        expect(rows[0].value).toBe(200);
    });

    it('returns an empty array for empty input', () => {
        expect(parseSnapshotCsv('')).toEqual([]);
        expect(parseSnapshotCsv('Date,Value,Invested,Notes')).toEqual([]);
    });
    it('preserves explicit opening metadata, linked transfer and zero-value snapshots', () => {
        const csv = [
            'Date,Value,Investment Change,Notes,Flow Kind,Opening Capital,Transfer ID',
            '2024-01-01,150,0,"Existing, ""held""",opening,100,',
            '2024-02-01,0,-150,"Moved",transfer,,c4ea54c3-5656-49e9-a1bc-7057dfd1c9a0',
        ].join('\n');
        expect(parseSnapshotCsv(csv)).toMatchObject([
            {
                value: 150,
                investmentChange: 0,
                notes: 'Existing, "held"',
                flowKind: 'opening',
                openingCapital: 100,
            },
            {
                value: 0,
                investmentChange: -150,
                flowKind: 'transfer',
                transferId: 'c4ea54c3-5656-49e9-a1bc-7057dfd1c9a0',
            },
        ]);
    });
});
