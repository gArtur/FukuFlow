import { describe, expect, it } from 'vitest';
import type { Asset, ValueEntry } from '../../types';
import { resolveScopeFlows, capitalChangeForSnapshot } from '../../utils/scopeFlows';

const asset = (id: string, valueHistory: ValueEntry[]): Asset => ({
    id,
    name: id,
    category: 'cash',
    ownerId: id,
    purchaseDate: '2024-01-01',
    purchaseAmount: 0,
    currentValue: 0,
    valueHistory,
});

describe('scope-aware Snapshot classification', () => {
    it('separates historical invested capital from an opening valuation and marks legacy prehistory', () => {
        const existing = asset('existing', [
            { id: 1, date: '2024-01-01', value: 150, flowKind: 'opening', openingCapital: 100 },
            { id: 2, date: '2024-02-01', value: 170, flowKind: 'external' },
        ]);
        const legacy = asset('legacy', [{ date: '2024-02-01', value: 50, investmentChange: 40 }]);
        const funded = asset('funded', [
            { date: '2024-03-01', value: 20, flowKind: 'external', investmentChange: 20 },
        ]);
        const scope = resolveScopeFlows([existing, legacy, funded]);
        expect(capitalChangeForSnapshot(existing.valueHistory[0])).toBe(100);
        expect(scope.openingBalances).toEqual([
            {
                assetId: 'existing',
                date: '2024-01-01',
                value: 150,
                historicalCapital: 100,
                estimated: false,
            },
            {
                assetId: 'legacy',
                date: '2024-02-01',
                value: 50,
                historicalCapital: 40,
                estimated: true,
            },
        ]);
        expect(scope.flows).toMatchObject([
            { assetId: 'existing', date: '2024-01-01', amount: 150, kind: 'scope-entry' },
            {
                assetId: 'legacy',
                date: '2024-02-01',
                amount: 50,
                kind: 'scope-entry',
                estimated: true,
            },
            { assetId: 'funded', date: '2024-03-01', amount: 20, kind: 'external' },
        ]);
    });

    it('nets linked transfers within a scope and preserves value in transit', () => {
        const source = asset('source', [
            { date: '2024-01-01', value: 100, flowKind: 'opening', openingCapital: 100 },
            {
                date: '2024-02-01',
                value: 75,
                investmentChange: -25,
                flowKind: 'transfer',
                transferId: 'pair',
                transferComplete: true,
            },
        ]);
        const destination = asset('destination', [
            { date: '2024-01-01', value: 100, flowKind: 'opening', openingCapital: 100 },
            {
                date: '2024-02-03',
                value: 125,
                investmentChange: 25,
                flowKind: 'transfer',
                transferId: 'pair',
                transferComplete: true,
            },
        ]);
        const aggregate = resolveScopeFlows([source, destination]);
        expect(aggregate.flows.filter(flow => flow.kind === 'external')).toEqual([]);
        expect(aggregate.inTransitValueAt('2024-01-31')).toBe(0);
        expect(aggregate.inTransitValueAt('2024-02-01')).toBe(25);
        expect(aggregate.inTransitValueAt('2024-02-03')).toBe(0);
        expect(resolveScopeFlows([source]).flows.at(-1)).toMatchObject({
            amount: -25,
            date: '2024-02-01',
            estimated: false,
        });
        expect(resolveScopeFlows([destination]).flows.at(-1)).toMatchObject({
            amount: 25,
            date: '2024-02-03',
            estimated: false,
        });
        source.valueHistory[1].transferComplete = false;
        expect(resolveScopeFlows([source]).flows.at(-1)).toMatchObject({
            amount: -25,
            estimated: true,
        });
    });

    it('flags a later scope addition, absent valuations and raw movements without inferred linkage', () => {
        const first = asset('first', [
            { date: '2024-01-01', value: 100, flowKind: 'opening', openingCapital: 100 },
            { date: '2024-02-03', value: 75, investmentChange: -25 },
        ]);
        const second = asset('second', [
            { date: '2024-02-01', value: 100, flowKind: 'opening', openingCapital: null },
            { date: '2024-02-03', value: 125, investmentChange: 25 },
        ]);
        const result = resolveScopeFlows([first, second, asset('unmeasured', [])]);
        expect(result.unmeasuredAssetIds).toEqual(['unmeasured']);
        expect(result.flows[1]).toMatchObject({
            assetId: 'second',
            amount: 100,
            kind: 'scope-entry',
            estimated: true,
        });
        expect(result.flows.slice(2)).toMatchObject([
            { amount: -25, estimated: true },
            { amount: 25, estimated: true },
        ]);
        expect(result.inTransitValueAt('2024-02-03')).toBe(0);
    });
});
