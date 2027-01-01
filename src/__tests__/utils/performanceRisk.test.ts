import { describe, expect, it } from 'vitest';
import type { Asset, ValueEntry } from '../../types';
import { calculateMonthlyRisk } from '../../utils/performanceRisk';
import {
    calculatePerformance,
    annualizedModifiedDietz,
    annualizedReturnDetails,
} from '../../utils/performance';

const opening = (date: string, value: number): ValueEntry => ({
    date,
    value,
    flowKind: 'opening',
    openingCapital: value,
});
const close = (date: string, value: number, investmentChange = 0): ValueEntry => ({
    date,
    value,
    investmentChange,
    flowKind: 'external',
});
const asset = (valueHistory: ValueEntry[]): Asset => ({
    id: 'a',
    name: 'Cash',
    ownerId: 'owner',
    category: 'cash',
    currentValue: valueHistory.at(-1)?.value ?? 0,
    purchaseAmount: 100,
    purchaseDate: valueHistory[0]?.date ?? '2024-01-01',
    valueHistory,
});
const measure = (a: Asset, from: string, to: string) =>
    calculatePerformance([a], new Date(from), new Date(to));

describe('annualized Modified Dietz estimate', () => {
    it('keeps December valuations eligible on January 1 while excluding the unobserved January risk month', () => {
        const a = asset([opening('2025-12-31', 100), close('2026-12-30', 125)]);
        const result = measure(a, '2026-01-01', '2027-01-01');
        expect(annualizedModifiedDietz(result)).not.toBeNull();
        expect(
            calculateMonthlyRisk([a], result).observations.some(month => month.month === '2027-01')
        ).toBe(false);
    });

    it.each([
        ['monthly', '2025-01-18', '2025-12-18', '2026-01-18', '2026-01-19'],
        ['monthly', '2026-02-28', '2027-01-31', '2027-02-28', '2027-03-01'],
        ['monthly', '2027-02-28', '2028-01-31', '2028-02-29', '2028-03-01'],
        ['monthly', '2026-03-31', '2027-02-28', '2027-03-31', '2027-04-01'],
        ['quarterly', '2025-01-15', '2025-10-15', '2026-01-15', '2026-01-16'],
        ['semiannual', '2026-03-31', '2026-09-30', '2027-03-31', '2027-04-01'],
        ['annual', '2027-02-28', '2028-02-29', '2029-02-28', '2029-03-01'],
    ] as const)(
        'uses an inclusive %s rolling deadline for %s / %s',
        (frequency, first, last, deadline, expired) => {
            const a = {
                ...asset([opening(first, 100), close(last, 125)]),
                valuationFrequency: frequency,
            };
            const start = new Date(Date.parse(first) + 86400000).toISOString().slice(0, 10);
            expect(annualizedReturnDetails(measure(a, start, deadline))).toMatchObject({
                quality: 'estimated',
                issues: [],
            });
            expect(annualizedReturnDetails(measure(a, start, expired))).toMatchObject({
                value: null,
                issues: [
                    {
                        boundary: 'closing',
                        reason: 'overdue',
                        valuationDate: last,
                        validThrough: deadline,
                        frequency,
                    },
                ],
            });
        }
    );

    it('reports the stale opening of a mixed portfolio and the missing valuation of an existing asset', () => {
        const good = asset([opening('2025-12-31', 100), close('2026-12-31', 125)]);
        const stale = {
            ...asset([opening('2025-11-29', 100), close('2026-12-31', 120)]),
            id: 'stale',
        };
        const missing = { ...asset([]), id: 'missing', purchaseDate: '2025-01-01' };
        const result = annualizedReturnDetails(
            calculatePerformance(
                [good, stale, missing],
                new Date('2026-01-01'),
                new Date('2026-12-31')
            )
        );
        expect(result.value).toBeNull();
        expect(result.issues).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    assetId: 'stale',
                    boundary: 'opening',
                    reason: 'overdue',
                    validThrough: '2025-12-29',
                }),
                expect.objectContaining({
                    assetId: 'missing',
                    boundary: 'closing',
                    reason: 'missing',
                }),
            ])
        );
        expect(annualizedModifiedDietz(measure(good, '2026-01-01', '2026-12-31'))).toBe(25);
    });

    it('uses only valuations on or before the closing boundary and accepts documented first funding', () => {
        const funded = asset([
            close('2026-01-01', 100, 100),
            close('2026-12-31', 120),
            close('2027-01-02', 900),
        ]);
        const result = measure(funded, '2026-01-01', '2026-12-31');
        expect(result.coverage[0].closingValuationDate).toBe('2026-12-31');
        expect(annualizedModifiedDietz(result)).toBeCloseTo(20.054945, 5);
    });

    it('requires the full anniversary and handles both directions across leap February', () => {
        const a = asset([
            opening('2027-02-28', 100),
            close('2028-02-28', 110),
            close('2028-02-29', 110),
        ]);
        expect(annualizedModifiedDietz(measure(a, '2027-03-01', '2028-02-29'))).toBe(10);
        // A closing date one day before the January anniversary is too short.
        const b = asset([opening('2026-01-01', 100), close('2026-12-31', 110)]);
        expect(annualizedModifiedDietz(measure(b, '2026-01-02', '2026-12-31'))).toBeNull();
    });
    it('requires a complete measured calendar year and preserves the exact leap-year rate', () => {
        const a = asset([
            opening('2023-12-31', 100),
            close('2024-06-30', 110),
            close('2024-12-31', 125),
        ]);
        expect(annualizedModifiedDietz(measure(a, '2024-01-01', '2024-06-30'))).toBeNull();
        expect(annualizedModifiedDietz(measure(a, '2024-01-01', '2024-12-31'))).toBe(25);
    });
    it('accepts valuation dates within the configured frequency and rejects overdue valuations', () => {
        const monthly = asset([opening('2023-12-15', 100), close('2024-12-18', 125)]);
        expect(annualizedModifiedDietz(measure(monthly, '2024-01-01', '2024-12-31'))).toBe(25);
        const quarterly = {
            ...asset([opening('2023-10-15', 100), close('2024-10-18', 125)]),
            valuationFrequency: 'quarterly' as const,
        };
        expect(annualizedModifiedDietz(measure(quarterly, '2024-01-01', '2024-12-31'))).toBe(25);
        expect(
            annualizedModifiedDietz(
                measure({ ...quarterly, valuationFrequency: 'monthly' }, '2024-01-01', '2024-12-31')
            )
        ).toBeNull();
    });

    it.each([false, true])(
        'does not require a new valuation for an asset withdrawn before the measured year (zero confirmation: %s)',
        confirmZero => {
            const active = asset([opening('2023-12-15', 100), close('2024-12-18', 125)]);
            const closed = {
                ...asset([
                    opening('2023-10-01', 100),
                    close('2023-11-15', 0, -100),
                    ...(confirmZero ? [close('2024-01-15', 0)] : []),
                ]),
                id: 'closed',
            };
            const result = calculatePerformance(
                [active, closed],
                new Date('2024-01-01'),
                new Date('2024-12-31')
            );
            expect(annualizedModifiedDietz(result)).toBe(25);
            expect(result.reasons).toEqual(['carried-valuation']);
        }
    );

    it('does not exempt an asset with an intervening nonzero valuation', () => {
        const active = asset([opening('2023-12-15', 100), close('2024-12-18', 125)]);
        const reopened = {
            ...asset([
                opening('2023-10-01', 100),
                close('2023-11-15', 0, -100),
                close('2024-06-15', 10),
                close('2024-07-15', 0),
            ]),
            id: 'reopened',
        };
        const result = calculatePerformance(
            [active, reopened],
            new Date('2024-01-01'),
            new Date('2024-12-31')
        );
        expect(result.coverage.find(item => item.assetId === 'reopened')?.inactive).toBe(false);
        expect(annualizedModifiedDietz(result)).toBeNull();
    });

    it('does not infer permanent liquidation from a zero valuation reached within the period', () => {
        const a = asset([opening('2025-12-31', 100), close('2026-06-30', 0)]);
        const result = annualizedReturnDetails(measure(a, '2026-01-01', '2026-12-31'));
        expect(result).toMatchObject({
            value: null,
            issues: [{ boundary: 'closing', reason: 'overdue', valuationDate: '2026-06-30' }],
        });
    });

    it('requires both boundaries to be current for every asset in a mixed-frequency portfolio', () => {
        const quarterly = {
            ...asset([opening('2023-10-15', 100), close('2024-10-18', 125)]),
            id: 'quarterly',
            valuationFrequency: 'quarterly' as const,
        };
        const measurePortfolio = (monthly: Asset) =>
            calculatePerformance(
                [monthly, quarterly],
                new Date('2024-01-01'),
                new Date('2024-12-31')
            );
        expect(
            annualizedModifiedDietz(
                measurePortfolio(asset([opening('2023-12-15', 100), close('2024-12-18', 125)]))
            )
        ).toBe(25);
        expect(
            annualizedModifiedDietz(
                measurePortfolio(asset([opening('2023-11-15', 100), close('2024-12-18', 125)]))
            )
        ).toBeNull();
        expect(
            annualizedModifiedDietz(
                measurePortfolio(asset([opening('2023-12-15', 100), close('2024-11-18', 125)]))
            )
        ).toBeNull();
    });
});

describe('Monthly risk from contiguous valuations', () => {
    it('never counts a January-to-April gap as an April monthly observation', () => {
        const a = asset([opening('2024-01-31', 100), close('2024-04-30', 140)]);
        const result = calculateMonthlyRisk([a], measure(a, '2024-02-01', '2024-04-30'));
        expect(result).toMatchObject({
            expectedMonths: 3,
            observationCount: 0,
            coverage: 'unavailable',
            volatility: null,
            maxDrawdown: null,
        });
    });
});

it('annualizes the official four-year cash-flow fixture to 1.84% and keeps the full precision return', () => {
    const movements: [string, number][] = [
        ['2017-01-08', 200000],
        ['2017-12-24', -50000],
        ['2018-02-20', -200000],
        ['2018-03-06', 150000],
        ['2018-12-11', -20000],
        ['2019-06-25', 100000],
        ['2019-07-03', 30000],
        ['2019-08-14', -50000],
        ['2020-03-21', -200000],
        ['2020-06-04', 80000],
        ['2020-11-22', -50000],
        ['2020-12-03', 150000],
    ];
    const a = asset([
        opening('2016-12-31', 2000000),
        ...movements.map(([date, amount]) => close(date, 2000000, amount)),
        close('2020-12-31', 2300000),
    ]);
    const result = measure(a, '2017-01-01', '2020-12-31');
    expect(result.gainPercent).toBeCloseTo(7.548461471394573, 10);
    expect(annualizedModifiedDietz(result)).toBeCloseTo(1.84, 2);
});

it('annualizes loss, gain, flat and leap-day anniversaries without non-finite numbers', () => {
    expect(
        annualizedModifiedDietz(
            measure(
                asset([opening('2024-02-29', 100), close('2025-02-28', 121)]),
                '2024-03-01',
                '2025-02-28'
            )
        )
    ).toBe(21);
    expect(
        annualizedModifiedDietz(
            measure(
                asset([opening('2023-12-31', 100), close('2025-12-31', 121)]),
                '2024-01-01',
                '2025-12-31'
            )
        )
    ).toBeCloseTo(10, 10);
    expect(
        annualizedModifiedDietz(
            measure(
                asset([opening('2023-12-31', 100), close('2025-12-31', 81)]),
                '2024-01-01',
                '2025-12-31'
            )
        )
    ).toBeCloseTo(-10, 10);
    expect(
        annualizedModifiedDietz(
            measure(
                asset([opening('2023-12-31', 100), close('2024-12-31', 100)]),
                '2024-01-01',
                '2024-12-31'
            )
        )
    ).toBe(0);
    expect(
        annualizedModifiedDietz(
            measure(
                asset([opening('2023-12-31', 100), close('2024-12-31', 0)]),
                '2024-01-01',
                '2024-12-31'
            )
        )
    ).toBe(-100);
    expect(
        annualizedModifiedDietz(
            measure(
                asset([opening('2023-12-31', 100), close('2024-12-31', -1)]),
                '2024-01-01',
                '2024-12-31'
            )
        )
    ).toBeNull();
    expect(
        annualizedModifiedDietz(
            measure(
                asset([opening('2023-12-31', 100), close('2024-12-31', 0, -1500)]),
                '2024-01-01',
                '2024-12-31'
            )
        )
    ).toBe(1400);
    expect(
        annualizedModifiedDietz(
            measure(
                asset([opening('2023-12-31', 100), close('2024-01-01', 0, -150)]),
                '2024-01-01',
                '2024-12-31'
            )
        )
    ).toBeNull();
    expect(annualizedModifiedDietz(measure(asset([]), '2024-01-01', '2024-12-31'))).toBeNull();
});

it('uses actual anniversary-year days for a remaining partial year', () => {
    // From 2025-06-30 back to 2024-06-30 is one year; the preceding 182/366 days are fractional.
    const a = asset([opening('2023-12-31', 100), close('2025-06-30', 121)]);
    expect(annualizedModifiedDietz(measure(a, '2024-01-01', '2025-06-30'))).toBeCloseTo(
        13.577147988125915,
        8
    );
});

it('links monthly returns and computes the sample standard deviation from independent observed returns', () => {
    const a = asset([
        opening('2024-01-31', 100),
        close('2024-02-29', 120),
        close('2024-03-31', 90),
        close('2024-04-30', 99),
    ]);
    const r = calculateMonthlyRisk([a], measure(a, '2024-02-01', '2024-04-30'));
    expect(r.observations.map(o => o.returnPercent)).toEqual([20, -25, 10]);
    expect(r.maxDrawdown).toBeCloseTo(-25, 10);
    expect(r.volatility).toBeCloseTo(23.62907813126304, 8);
    expect(r).toMatchObject({
        observationCount: 3,
        expectedMonths: 3,
        coverage: 'complete',
        volatilityObservationCount: 3,
    });
    expect(r.segments[0].at(-1)?.wealthIndex).toBeCloseTo(0.99);
});

it('leaves insufficient periods unavailable but recognizes genuinely flat and pure external funding paths', () => {
    const a = asset([
        opening('2024-01-31', 100),
        close('2024-02-29', 200, 100),
        close('2024-03-31', 100, -100),
    ]);
    const one = calculateMonthlyRisk([a], measure(a, '2024-02-01', '2024-02-29'));
    expect(one).toMatchObject({ volatility: null, maxDrawdown: 0, observationCount: 1 });
    const two = calculateMonthlyRisk([a], measure(a, '2024-02-01', '2024-03-31'));
    expect(two).toMatchObject({
        volatility: 0,
        maxDrawdown: 0,
        observationCount: 2,
        coverage: 'complete',
    });
    const empty = asset([opening('2024-01-31', 100)]);
    expect(calculateMonthlyRisk([empty], measure(empty, '2024-02-01', '2024-04-30'))).toMatchObject(
        { volatility: null, maxDrawdown: null, observationCount: 0, coverage: 'unavailable' }
    );
});

it('uses a distinct measurement segment after total loss and a later funding event', () => {
    const a = asset([
        opening('2024-01-31', 100),
        close('2024-02-29', 0),
        close('2024-03-15', 100, 100),
        close('2024-03-31', 110),
        close('2024-04-30', 121),
    ]);
    const r = calculateMonthlyRisk([a], measure(a, '2024-02-01', '2024-04-30'));
    expect(r.maxDrawdown).toBe(-100);
    expect(r.coverage).toBe('partial');
    expect(r.segments).toHaveLength(2);
    expect(r.segments[0]).toMatchObject([{ month: '2024-02', wealthIndex: 0, drawdown: -100 }]);
    expect(r.segments[1][0].wealthIndex).toBeCloseTo(1.19375, 8);
    expect(r.volatilityObservationCount).toBe(2);
    expect(r.volatility).toBeCloseTo(6.629126073623883, 8);
});

it('never silently joins gaps or estimates stale-valued multi-asset portfolios as complete monthly coverage', () => {
    const a = asset([
        opening('2024-01-31', 100),
        close('2024-02-29', 110),
        close('2024-04-30', 121),
        close('2024-05-31', 133.1),
        close('2024-06-30', 119.79),
    ]);
    const r = calculateMonthlyRisk([a], measure(a, '2024-02-01', '2024-06-30'));
    expect(r.observations.map(o => o.returnPercent)).toEqual([
        10,
        null,
        null,
        expect.closeTo(10),
        expect.closeTo(-10),
    ]);
    expect(r).toMatchObject({
        observationCount: 3,
        expectedMonths: 5,
        coverage: 'partial',
        volatilityObservationCount: 2,
        volatilityFrom: '2024-05',
        volatilityTo: '2024-06',
    });
    expect(r.maxDrawdown).toBeCloseTo(-10, 8);
    expect(r.volatility).toBeCloseTo(14.142135623730951, 8);
    const b = { ...asset([opening('2024-01-31', 100), close('2024-06-30', 120)]), id: 'b' };
    const combined = calculatePerformance([a, b], new Date('2024-02-01'), new Date('2024-06-30'));
    expect(calculateMonthlyRisk([a, b], combined)).toMatchObject({
        coverage: 'unavailable',
        observationCount: 0,
    });
});

it('keeps a profitable full withdrawal measurable and withholds negative wealth or zero weighted exposure', () => {
    const a = asset([opening('2024-01-31', 100), close('2024-02-29', 0, -120)]);
    expect(calculateMonthlyRisk([a], measure(a, '2024-02-01', '2024-02-29'))).toMatchObject({
        maxDrawdown: 0,
        bestMonth: 20,
        volatility: null,
    });
    const b = asset([opening('2024-01-31', 100), close('2024-02-29', -1)]);
    expect(calculateMonthlyRisk([b], measure(b, '2024-02-01', '2024-02-29'))).toMatchObject({
        observationCount: 0,
        maxDrawdown: null,
    });
});
