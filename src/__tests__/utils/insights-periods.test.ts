import { expect, it } from 'vitest';
import { shiftPeriod, periodLabel, buildReport } from '../../utils/insights';
import { calculatePerformance } from '../../utils/performance';
import type { Asset } from '../../types';

const asset: Asset = {
    id: 'x',
    ownerId: 'x',
    name: 'X',
    category: 'cash',
    currentValue: 0,
    purchaseDate: '2024-12-31',
    purchaseAmount: 100,
    valueHistory: [
        { date: '2024-12-31', value: 100, investmentChange: 100 },
        { date: '2025-01-01', value: 110, investmentChange: 10 },
        { date: '2025-02-14', value: 180, investmentChange: 60 },
        { date: '2025-03-31', value: 200 },
        { date: '2025-04-01', value: 140, investmentChange: -50 },
        { date: '2025-12-31', value: 155 },
        { date: '2026-01-01', value: 1000, investmentChange: 845 },
    ],
};

it('uses full calendar intervals for signed changes and Dashboard Period Return', () => {
    for (const [unit, end, closing, net] of [
        ['Quarter', '2025-03-31', 200, 70],
        ['Year', '2025-12-31', 155, 20],
    ] as const) {
        const report = buildReport([asset], '2025-01', unit, '2026-02-01');
        expect(report).toMatchObject({ opening: 100, closing, net });
        expect(report.periodReturn).toBeCloseTo(
            calculatePerformance([asset], new Date('2025-01-01'), new Date(end)).gainPercent
        );
    }
    expect(buildReport([asset], '2025-01', 'Year', '2025-02-15')).toMatchObject({
        closing: 180,
        net: 70,
    });
    expect(shiftPeriod('2025-01', -1, 'Quarter')).toBe('2024-10');
    expect(periodLabel('2024-10', 'Quarter')).toBe('Q4 2024');
    expect(periodLabel('2024-01', 'Year')).toBe('2024');
});

it('treats a linked Transfer as an Investment Change only when the other asset is outside the report', () => {
    const makeAsset = (id: string, value: number, investmentChange: number): Asset => ({
        ...asset,
        id,
        currentValue: value,
        valueHistory: [
            { date: '2024-12-31', value: 100, flowKind: 'opening', openingCapital: 100 },
            {
                date: '2025-01-15',
                value,
                investmentChange,
                flowKind: 'transfer',
                transferId: 'pair',
                transferComplete: true,
            },
            { date: '2025-01-31', value },
        ],
    });
    const source = makeAsset('source', 75, -25);
    const destination = makeAsset('destination', 125, 25);
    const report = (assets: Asset[]) => buildReport(assets, '2025-01', 'Month', '2025-02-01');
    expect(report([source])).toMatchObject({
        opening: 100,
        closing: 75,
        net: -25,
        result: 0,
        periodReturn: 0,
    });
    expect(report([destination])).toMatchObject({
        opening: 100,
        closing: 125,
        net: 25,
        result: 0,
        periodReturn: 0,
    });
    expect(report([source, destination])).toMatchObject({
        opening: 200,
        closing: 200,
        net: 0,
        result: 0,
        periodReturn: 0,
    });
});
