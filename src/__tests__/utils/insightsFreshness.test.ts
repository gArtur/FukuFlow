import { it, expect, vi } from 'vitest';
import type { Asset } from '../../types';
import { buildReport } from '../../utils/insights';

const fund: Asset = {
    id: 'fund',
    name: 'Fund',
    category: 'etf',
    ownerId: 'owner',
    purchaseAmount: 100,
    purchaseDate: '2024-12-01',
    currentValue: 100,
    valueHistory: [{ date: '2024-12-01', value: 100, flowKind: 'opening', openingCapital: 100 }],
};

it('uses the preceding month for opening and the selected month for closing freshness', () => {
    const january = buildReport([fund], '2025-01');
    expect(january).toMatchObject({
        openingStatus: { updated: 1, expected: 1 },
        closingStatus: { updated: 0, expected: 1 },
        closing: 100,
        provisional: true,
        ongoing: false,
        assets: [{ estimated: true }],
    });
    const property = { ...fund, valuationFrequency: 'quarterly' as const };
    expect(buildReport([property], '2025-02').provisional).toBe(false);
    expect(buildReport([property], '2025-03').provisional).toBe(true);
    expect(
        buildReport([{ ...fund, valuationFrequency: 'semiannual' }], '2025-05').provisional
    ).toBe(false);
    expect(buildReport([{ ...fund, valuationFrequency: 'annual' }], '2025-12').provisional).toBe(
        true
    );
});

it('distinguishes an estimated result from a valuation that needs updating', () => {
    const updated = {
        ...fund,
        valueHistory: [...fund.valueHistory, { date: '2025-01-15', value: 110 }],
    };
    expect(buildReport([updated], '2025-01')).toMatchObject({
        openingStatus: { updated: 1, expected: 1 },
        closingStatus: { updated: 1, expected: 1 },
        quality: 'estimated',
        assets: [{ estimated: true, valuationOverdue: false }],
    });
    expect(buildReport([updated], '2025-02')).toMatchObject({
        closingStatus: { updated: 0, expected: 1 },
        assets: [{ valuationOverdue: true }],
    });
});

it('flags an existing holding with a missing opening valuation but exempts new funding', () => {
    const snapshot = { date: '2025-01-15', value: 100 };
    const imported = { ...fund, valueHistory: [snapshot] };
    expect(buildReport([imported], '2025-01')).toMatchObject({
        openingStatus: { updated: 0, expected: 1 },
        closingStatus: { updated: 1, expected: 1 },
        assets: [{ valuationOverdue: true }],
    });
    expect(buildReport([{ ...imported, purchaseDate: '2025-01-15' }], '2025-01')).toMatchObject({
        openingStatus: { updated: 0, expected: 0 },
        assets: [{ valuationOverdue: false }],
    });
    const funded = {
        ...imported,
        valueHistory: [{ ...snapshot, flowKind: 'external' as const, investmentChange: 100 }],
    };
    expect(buildReport([funded], '2025-01')).toMatchObject({
        openingStatus: { updated: 0, expected: 0 },
        assets: [{ valuationOverdue: false }],
    });
});

it('counts missing history only for assets already held, and rechecks edits', () => {
    const empty = { ...fund, valueHistory: [] };
    const january = buildReport([empty], '2025-01');
    expect(january).toMatchObject({
        openingStatus: { updated: 0, expected: 1 },
        closingStatus: { updated: 0, expected: 1 },
        provisional: true,
        periodReturn: null,
        assets: [],
    });
    const newlyBought = {
        ...empty,
        purchaseDate: '2025-01-15',
        valueHistory: [{ date: '2025-01-15', value: 100, investmentChange: 100 }],
    };
    expect(buildReport([newlyBought], '2025-01')).toMatchObject({
        openingStatus: { updated: 0, expected: 0 },
        closingStatus: { updated: 1, expected: 1 },
        provisional: true,
    });
    const updated = {
        ...fund,
        valueHistory: [...fund.valueHistory, { date: '2025-01-31', value: 100 }],
    };
    expect(buildReport([updated], '2025-01')).toMatchObject({
        provisional: true,
        periodReturn: 0,
    });
    expect(buildReport([updated], '2025-01', 'Month', '2025-01-15')).toMatchObject({
        ongoing: true,
        provisional: true,
        closingStatus: { updated: 0, expected: 1 },
    });
    updated.valueHistory[1].date = '2025-01-15';
    expect(buildReport([updated], '2025-01', 'Month', '2025-01-15')).toMatchObject({
        ongoing: true,
        provisional: true,
        closingStatus: { updated: 1, expected: 1 },
    });
});

it('ignores future holdings but flags an unexplained initial balance', () => {
    const imported = {
        ...fund,
        purchaseDate: '2020-01-01',
        valueHistory: [{ date: '2025-02-01', value: 100 }],
    };
    expect(buildReport([imported], '2025-01').closingStatus.expected).toBe(0);
    expect(buildReport([imported], '2025-02').provisional).toBe(true);
});

it('does not count an unexplained initial balance as income after a later deposit', () => {
    const imported = {
        ...fund,
        valueHistory: [
            { date: '2025-01-03', value: 100 },
            { date: '2025-01-10', value: 110, investmentChange: 10 },
        ],
    };
    expect(buildReport([imported], '2025-01')).toMatchObject({
        provisional: true,
        periodReturn: 0,
        opening: 100,
        change: 10,
        result: 0,
        quality: 'estimated',
        net: 10,
        closing: 110,
        assets: [{ estimated: true, opening: 100, change: 10, result: 0, periodReturn: 0 }],
    });
});

it('uses the same local calendar as the period picker on the first day of a month', () => {
    vi.useFakeTimers();
    try {
        vi.setSystemTime(new Date(2025, 0, 1, 0, 1));
        const first = {
            ...fund,
            valueHistory: [...fund.valueHistory, { date: '2025-01-01', value: 125 }],
        };
        expect(buildReport([first], '2025-01')).toMatchObject({ ongoing: true, closing: 125 });
        expect(buildReport([first], '2024-12').ongoing).toBe(false);
    } finally {
        vi.useRealTimers();
    }
});
