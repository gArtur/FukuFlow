import { it, expect } from 'vitest';
import type { Asset } from '../../types';
import { buildReport } from '../../utils/insights';
import { calculatePerformance } from '../../utils/performance';

const fund: Asset = {
    id: 'fund',
    name: 'Fund',
    category: 'etf',
    ownerId: 'owner',
    purchaseAmount: 0,
    purchaseDate: '2024-01-01',
    currentValue: 0,
    valueHistory: [
        { date: '2024-12-31', value: 250000, investmentChange: 250000 },
        { date: '2025-01-01', value: 253000, investmentChange: 3000 },
        { date: '2025-01-15', value: 256000, investmentChange: 2000 },
        { date: '2025-01-31', value: 258420 },
        { date: '2025-02-01', value: 200000, investmentChange: -58420 },
    ],
};

it('reconciles all January changes with the Dashboard over the same boundaries', () => {
    const report = buildReport([fund], '2025-01');
    expect(report).toMatchObject({
        opening: 250000,
        closing: 258420,
        net: 5000,
        result: 3420,
        change: 8420,
    });
    expect(report.periodReturn).toBeCloseTo(
        calculatePerformance([fund], new Date('2025-01-01'), new Date('2025-01-31')).gainPercent
    );
});

it('recomputes the result from edited Snapshots and ignores derived asset totals', () => {
    const valueHistory = fund.valueHistory.map(entry =>
        entry.date === '2025-01-31' ? { ...entry, value: 248000 } : entry
    );
    expect(buildReport([{ ...fund, valueHistory }], '2025-01').result).toBe(-7000);
    expect(buildReport([{ ...fund, valueHistory: [] }], '2025-01').periodReturn).toBeNull();
});

it('includes the first trading day in both the Dashboard and Insights', () => {
    const asset = {
        ...fund,
        valueHistory: [
            { date: '2024-12-31', value: 100, investmentChange: 100 },
            { date: '2025-01-01', value: 110 },
            { date: '2025-01-31', value: 121 },
        ],
    };
    expect(buildReport([asset], '2025-01').periodReturn).toBeCloseTo(21);
    for (const start of ['2025-01-01', '2025-01-01T14:00:00Z']) {
        const dashboard = calculatePerformance([asset], new Date(start), new Date('2025-01-31'));
        expect(dashboard.startValue).toBe(100);
        expect(dashboard.gainPercent).toBeCloseTo(21);
    }
});

it('uses the official weighted June fixture and recognizes an opening balance as measured baseline', () => {
    const asset: Asset = {
        ...fund,
        valueHistory: [
            { date: '2025-05-31', value: 100000, flowKind: 'opening', openingCapital: 90000 },
            { date: '2025-06-06', value: 98000, investmentChange: -2000, flowKind: 'external' },
            { date: '2025-06-11', value: 118000, investmentChange: 20000, flowKind: 'external' },
            { date: '2025-06-30', value: 135000, flowKind: 'external' },
        ],
    };
    const report = buildReport([asset], '2025-06', 'Month', '2025-07-01');
    expect(report.result).toBe(17000);
    expect(report.periodReturn).toBeCloseTo(15.30612244898, 9);
    expect(report).toMatchObject({
        quality: 'measured',
        openingDate: '2025-05-31',
        closingDate: '2025-06-30',
    });
    const gap = buildReport([asset], '2025-07', 'Month', '2025-08-01');
    expect(gap.result).toBeNull();
    expect(gap.periodReturn).toBeNull();
});
