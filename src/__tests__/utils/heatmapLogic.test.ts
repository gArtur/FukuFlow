import { describe, it, expect } from 'vitest';
import { monthCell, calculateHeatmapData } from '../../utils/heatmapLogic';
import type { Asset } from '../../types';

function makeAsset(valueHistory: Asset['valueHistory']): Asset {
    return {
        id: 'test-asset',
        name: 'Test Asset',
        category: 'etf',
        ownerId: 'p1',
        purchaseAmount: 0,
        purchaseDate: '2024-01-01',
        currentValue: 0,
        valueHistory,
    };
}

describe('Asset Heatmap', () => {
    it('returns no history for an empty asset', () => {
        expect(calculateHeatmapData(makeAsset([]), '2024-12-31')).toEqual([]);
    });
    it('keeps the first unexplained balance as unavailable and measures later returns', () => {
        const asset = makeAsset([
            { date: '2024-01-01', value: 1000 },
            { date: '2024-02-01', value: 1100 },
        ]);
        const row = calculateHeatmapData(asset, '2024-12-31')[0];
        expect(row.cells[0]).toMatchObject({
            changePercent: null,
            changeValue: null,
            quality: 'unavailable',
        });
        expect(row.cells[1]).toMatchObject({
            changePercent: 10,
            changeValue: 100,
            quality: 'estimated',
        });
        expect(row.startValue).toBe(1000);
        expect(row.endValue).toBe(1100);
    });
    it('carries valuation dates through gaps without fake zero returns', () => {
        const asset = makeAsset([
            { date: '2023-12-01', value: 5000 },
            { date: '2024-02-01', value: 5200 },
        ]);
        const rows = calculateHeatmapData(asset, '2024-12-31');
        expect(rows.map(row => row.year)).toEqual([2024, 2023]);
        expect(rows[0].cells[0]).toMatchObject({
            value: 5000,
            hasData: false,
            changePercent: null,
            changeValue: null,
            closingValuationDate: '2023-12-01',
        });
        expect(rows[0].cells[1]).toMatchObject({
            hasData: true,
            quality: 'estimated',
            changeValue: 200,
        });
        expect(rows[1].cells.slice(0, 11)).toEqual(Array(11).fill(null));
    });
    it('uses the official weighted June fixture and identical period total', () => {
        const asset = makeAsset([
            { date: '2024-05-31', value: 100000, flowKind: 'opening', openingCapital: 100000 },
            { date: '2024-06-06', value: 98000, investmentChange: -2000, flowKind: 'external' },
            { date: '2024-06-11', value: 118000, investmentChange: 20000, flowKind: 'external' },
            { date: '2024-06-30', value: 135000, flowKind: 'external' },
        ]);
        const result = monthCell([asset], '2024-06', '2024-07-01');
        expect(result.change).toBe(17000);
        expect(result.changePercent).toBeCloseTo(15.30612244898, 9);
        expect(result.quality).toBe('measured');
    });
    it('retains the gain from full closing-day withdrawal while withholding a nonpositive weighted basis', () => {
        const asset = makeAsset([
            { date: '2024-01-31', value: 100, flowKind: 'opening', openingCapital: 100 },
            { date: '2024-02-29', value: 0, investmentChange: -120, flowKind: 'external' },
        ]);
        expect(monthCell([asset], '2024-02', '2024-03-01')).toMatchObject({
            change: 20,
            changePercent: 20,
        });
        asset.valueHistory[1] = {
            date: '2024-02-01',
            value: 0,
            investmentChange: -120,
            flowKind: 'external',
        };
        expect(monthCell([asset], '2024-02', '2024-03-01')).toMatchObject({
            change: 20,
            changePercent: null,
            quality: 'unavailable',
        });
    });
});
