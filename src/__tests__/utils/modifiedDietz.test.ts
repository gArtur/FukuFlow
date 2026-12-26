import { describe, expect, it } from 'vitest';
import type { Asset, ValueEntry } from '../../types';
import { calculatePerformance, toPeriodReturnSeries } from '../../utils/performance';
import { computeAssetGain } from '../../utils/assetGain';

const asset = (valueHistory: ValueEntry[], id = 'a'): Asset => ({
    id,
    name: id,
    ownerId: id,
    category: 'cash',
    currentValue: valueHistory.at(-1)?.value ?? 0,
    purchaseAmount: 100,
    purchaseDate: '2025-01-01',
    valueHistory,
});
const opening = (date: string, value: number, openingCapital = value): ValueEntry => ({
    date,
    value,
    flowKind: 'opening',
    openingCapital,
});
const entry = (date: string, value: number, investmentChange = 0): ValueEntry => ({
    date,
    value,
    investmentChange,
    flowKind: 'external',
});
const measure = (assets: Asset[], from = '2025-06-01', to = '2025-06-30') =>
    calculatePerformance(assets, new Date(from), new Date(to));

describe('Modified Dietz period performance', () => {
    it('matches the independent GIPS June EOD fixture', () => {
        const result = measure([
            asset([
                opening('2025-05-31', 100000),
                entry('2025-06-06', 98000, -2000),
                entry('2025-06-11', 118000, 20000),
                entry('2025-06-30', 135000),
            ]),
        ]);
        expect(result.calculatedGain).toBe(17000);
        expect(result.gainPercent).toBeCloseTo(15.30612244898, 10);
        expect(toPeriodReturnSeries(result.history).at(-1)).toBeCloseTo(15.30612244898, 10);
    });

    it('distinguishes early and late additions with the same absolute gain', () => {
        const timing = (date: string) =>
            measure([
                asset([
                    opening('2025-05-31', 1000),
                    entry(date, 2000, 1000),
                    entry('2025-06-30', 2100),
                ]),
            ]);
        expect(timing('2025-06-10')).toMatchObject({ calculatedGain: 100 });
        expect(timing('2025-06-10').gainPercent).toBeCloseTo(6, 10);
        expect(timing('2025-06-29').gainPercent).toBeCloseTo(9.67741935484, 10);
    });

    it('preserves a full profitable withdrawal and an amount with invalid weighted capital', () => {
        const closingWithdrawal = measure([
            asset([opening('2025-05-31', 100), entry('2025-06-30', 0, -120)]),
        ]);
        expect(closingWithdrawal).toMatchObject({
            currentValue: 0,
            calculatedGain: 20,
            gainPercent: 20,
            quality: 'measured',
        });
        expect(closingWithdrawal.history.at(-1)).toMatchObject({
            periodGain: 20,
            periodReturn: 20,
        });
        const earlyWithdrawal = measure([
            asset([opening('2025-05-31', 100), entry('2025-06-01', 0, -150)]),
        ]);
        expect(earlyWithdrawal.calculatedGain).toBe(50);
        expect(earlyWithdrawal.gainPercent).toBeNull();
        expect(earlyWithdrawal.reasons).toContain('non-positive-basis');
        expect(earlyWithdrawal.history.at(-1)).toMatchObject({
            periodGain: 50,
            periodReturn: null,
        });
    });

    it('uses the first closing valuation as a baseline for identical MAX and Custom intervals', () => {
        const existing = asset([opening('2025-05-31', 150, 100), entry('2025-06-30', 170)]);
        existing.purchaseAmount = 100;
        const maximal = measure([existing], '2025-05-31', '2025-06-30');
        expect(maximal).toEqual(
            calculatePerformance([existing], new Date('2025-05-31'), new Date('2025-06-30'), false)
        );
        expect(maximal).toMatchObject({
            openingDate: '2025-05-31',
            calculatedGain: 20,
            lifetimeGain: 70,
        });
        expect(maximal.gainPercent).toBeCloseTo(13.3333333333, 10);
        expect(toPeriodReturnSeries(maximal.history)[0]).toBe(0);
        const options = { assetsFollowGeneral: true, today: '2025-06-30' } as const;
        expect(computeAssetGain(existing, { ...options, timeRange: 'MAX' })).toEqual(
            computeAssetGain(existing, {
                ...options,
                timeRange: 'Custom',
                customStartDate: '2025-05-31',
                customEndDate: '2025-06-30',
            })
        );
        expect(computeAssetGain(existing).gain).toBe(70);
    });

    it('distinguishes measured zero, missing data, no capital and carried valuations', () => {
        const flat = asset([opening('2025-05-31', 100), entry('2025-06-30', 100)]);
        expect(measure([flat])).toMatchObject({
            quality: 'measured',
            gainPercent: 0,
            calculatedGain: 0,
        });
        expect(measure([asset([opening('2025-05-31', 0), entry('2025-06-30', 0)])])).toMatchObject({
            quality: 'unavailable',
            gainPercent: null,
            calculatedGain: 0,
        });
        expect(measure([asset([opening('2025-06-30', 100)])])).toMatchObject({
            quality: 'unavailable',
            gainPercent: null,
            calculatedGain: null,
        });
        expect(measure([asset([opening('2025-07-01', 100)])])).toMatchObject({
            quality: 'unavailable',
            gainPercent: null,
            calculatedGain: null,
        });
        expect(measure([flat], '2025-07-01', '2025-07-31')).toMatchObject({
            quality: 'unavailable',
            gainPercent: null,
            calculatedGain: null,
        });
        expect(measure([flat], '2025-06-01', '2025-07-31')).toMatchObject({
            quality: 'estimated',
            gainPercent: 0,
            calculatedGain: 0,
        });
    });

    it('aggregates external movements before rates, honoring same-day transfer pairs and valuation ordering', () => {
        const a = asset(
            [
                opening('2025-05-31', 100),
                {
                    ...entry('2025-06-15', 75, -25),
                    flowKind: 'transfer',
                    transferId: 'pair',
                    transferComplete: true,
                    id: 2,
                },
                { ...entry('2025-06-30', 80), id: 4 },
                { ...entry('2025-06-30', 999, 0), id: 3 },
            ],
            'a'
        );
        const b = asset(
            [
                opening('2025-05-31', 100),
                {
                    ...entry('2025-06-15', 125, 25),
                    flowKind: 'transfer',
                    transferId: 'pair',
                    transferComplete: true,
                },
                entry('2025-06-30', 130),
            ],
            'b'
        );
        expect(measure([a, b])).toMatchObject({
            currentValue: 210,
            netFlow: 0,
            calculatedGain: 10,
            gainPercent: 5,
        });
        expect(measure([a])).toMatchObject({ netFlow: -25, calculatedGain: 5 });
        expect(measure([b])).toMatchObject({ netFlow: 25, calculatedGain: 5 });
    });

    it('includes in-transit value between transfer dates and marks ambiguous later scope entry', () => {
        const a = asset(
            [
                opening('2025-05-31', 100),
                {
                    ...entry('2025-06-15', 75, -25),
                    flowKind: 'transfer',
                    transferId: 'pair',
                    transferComplete: true,
                },
                entry('2025-06-30', 75),
            ],
            'a'
        );
        const b = asset(
            [
                opening('2025-05-31', 100),
                {
                    ...entry('2025-06-18', 125, 25),
                    flowKind: 'transfer',
                    transferId: 'pair',
                    transferComplete: true,
                },
                entry('2025-06-30', 125),
            ],
            'b'
        );
        const result = measure([a, b]);
        expect(result.history.find(point => point.date === '2025-06-15')).toMatchObject({
            value: 200,
            invested: 200,
            periodGain: 0,
        });
        expect(result).toMatchObject({ netFlow: 0, calculatedGain: 0, gainPercent: 0 });
        const added = asset([opening('2025-06-15', 100, 50), entry('2025-06-30', 100)], 'b');
        expect(
            measure([asset([opening('2025-05-31', 100), entry('2025-06-30', 100)]), added])
        ).toMatchObject({ quality: 'estimated', netFlow: 100, calculatedGain: 0, gainPercent: 0 });
    });

    it('keeps an unexplained legacy opening valuation distinct from unknown lifetime capital', () => {
        const existing = asset([
            { date: '2025-05-31', value: 150, investmentChange: 0 },
            entry('2025-06-30', 170),
        ]);
        existing.purchaseAmount = 0;
        expect(measure([existing])).toMatchObject({
            calculatedGain: 20,
            lifetimeGain: null,
            quality: 'estimated',
        });
        expect(computeAssetGain(existing).gain).toBeNull();
    });

    it('retains all same-day flows and uses the final valuation in deterministic order', () => {
        const result = measure([
            asset([
                opening('2025-05-31', 1000),
                { ...entry('2025-06-15', 1050, -50), id: 3 },
                { ...entry('2025-06-15', 1100, 100), id: 2 },
                entry('2025-06-30', 1100),
            ]),
        ]);
        expect(result.netFlow).toBe(50);
        expect(result.flows).toHaveLength(2);
        expect(result.history.find(point => point.date === '2025-06-15')?.value).toBe(1050);
        expect(result.calculatedGain).toBe(50);
        expect(result.gainPercent).toBeCloseTo(4.878048780487805, 10);
    });
    it('rejects non-finite math and does not fabricate a zero return', () => {
        expect(
            measure([asset([opening('2025-05-31', 100), entry('2025-06-30', Infinity)])])
        ).toMatchObject({ quality: 'unavailable', calculatedGain: null, gainPercent: null });
        expect(
            measure([asset([opening('2025-05-31', 100), entry('2025-06-15', 100, Infinity)])])
        ).toMatchObject({
            quality: 'unavailable',
            calculatedGain: null,
            netFlow: null,
            gainPercent: null,
        });
    });
    it('matches GIPS 2.A.29 four-year Modified Dietz at full precision', () => {
        const flows: [string, number][] = [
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
        const result = measure(
            [
                asset([
                    opening('2016-12-31', 2000000),
                    ...flows.map(([day, amount]) => entry(day, 2000000, amount)),
                    entry('2020-12-31', 2300000),
                ]),
            ],
            '2017-01-01',
            '2020-12-31'
        );
        expect(result.gainPercent).toBeCloseTo(7.548461471394573, 10);
    });
});
