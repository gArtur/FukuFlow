import type { Asset, ValueEntry } from '../types';
import { orderedSnapshots } from './snapshotOrder';

/** Use getRandomValues so retry ids also work on non-localhost self-hosted HTTP. */
export function newTransferId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function capitalChangeForSnapshot(snapshot: ValueEntry): number {
    return (snapshot.investmentChange ?? 0) + (snapshot.openingCapital ?? 0);
}

/** Lifetime capital requires an opening capital record or known first funding. */
export function hasRecordedCapital(first: ValueEntry): boolean {
    if (first.flowKind === 'opening') return first.openingCapital != null;
    // A legacy zero was also the default when historical capital was not entered.
    if (!first.flowKind) return first.investmentChange != null && first.investmentChange !== 0;
    return first.flowKind === 'external' && (first.investmentChange ?? 0) > 0;
}
export interface ScopeFlow {
    assetId: string;
    date: string;
    amount: number;
    kind: 'scope-entry' | 'external';
    estimated: boolean;
}

export interface OpeningBalance {
    assetId: string;
    date: string;
    value: number;
    historicalCapital: number | null;
    estimated: boolean;
}

interface TransferLeg {
    assetId: string;
    date: string;
    amount: number;
    complete?: boolean;
}

/**
 * Classify persisted facts for the selected asset scope. Opening valuations
 * are scope additions, not dated funding: consumers measuring from the first
 * close use that opening baseline and exclude the addition at that close.
 * Legacy first rows are ambiguous opening valuations with historical capital.
 * For an incomplete or legacy movement retain its raw signed amount but mark
 * its classification estimated. No attempt is made to match raw movements.
 * A linked transfer that leaves and reaches two included assets contributes
 * in-transit value between the actual dates, and no external flow.
 */
export function resolveScopeFlows(assets: readonly Pick<Asset, 'id' | 'valueHistory'>[]) {
    const openingBalances: OpeningBalance[] = [];
    const flows: ScopeFlow[] = [];
    const transfers = new Map<string, TransferLeg[]>();
    const unmeasuredAssetIds: string[] = [];
    const inTransit: { departure: string; arrival: string; amount: number }[] = [];
    const histories = assets.map(asset => ({
        asset,
        snapshots: orderedSnapshots(asset.valueHistory),
    }));
    const earliest = histories
        .flatMap(({ snapshots }) => (snapshots.length ? [snapshots[0].date.slice(0, 10)] : []))
        .sort()[0];

    for (const { asset, snapshots } of histories) {
        if (!snapshots.length) unmeasuredAssetIds.push(asset.id);
        snapshots.forEach((snapshot, index) => {
            const date = snapshot.date.slice(0, 10);
            const amount = snapshot.investmentChange ?? 0;
            const explicitOpening = snapshot.flowKind === 'opening';
            const unknownInception = index === 0 && snapshot.flowKind === 'external' && amount <= 0;
            if (explicitOpening || (index === 0 && !snapshot.flowKind) || unknownInception) {
                openingBalances.push({
                    assetId: asset.id,
                    date,
                    value: snapshot.value,
                    historicalCapital: explicitOpening
                        ? (snapshot.openingCapital ?? null)
                        : unknownInception
                          ? null
                          : (snapshot.investmentChange ?? null),
                    estimated: !explicitOpening || index !== 0,
                });
                flows.push({
                    assetId: asset.id,
                    date,
                    amount: snapshot.value,
                    kind: 'scope-entry',
                    estimated: !explicitOpening || index !== 0 || date > earliest,
                });
                if (unknownInception && amount !== 0) {
                    flows.push({
                        assetId: asset.id,
                        date,
                        amount,
                        kind: 'external',
                        estimated: true,
                    });
                }
            } else if (snapshot.flowKind === 'transfer' && snapshot.transferId) {
                const legs = transfers.get(snapshot.transferId) ?? [];
                legs.push({
                    assetId: asset.id,
                    date,
                    amount,
                    complete: index === 0 ? false : snapshot.transferComplete,
                });
                transfers.set(snapshot.transferId, legs);
            } else if (amount !== 0) {
                flows.push({
                    assetId: asset.id,
                    date,
                    amount,
                    kind: 'external',
                    estimated: snapshot.flowKind !== 'external' || (index === 0 && amount <= 0),
                });
            }
        });
    }

    for (const legs of transfers.values()) {
        const source = legs.find(leg => leg.amount < 0);
        const destination = legs.find(leg => leg.amount > 0);
        if (
            legs.length === 2 &&
            source &&
            destination &&
            source.assetId !== destination.assetId &&
            source.amount === -destination.amount &&
            source.date <= destination.date &&
            legs.every(leg => leg.complete !== false)
        ) {
            inTransit.push({
                departure: source.date,
                arrival: destination.date,
                amount: destination.amount,
            });
        } else {
            for (const leg of legs) {
                flows.push({
                    assetId: leg.assetId,
                    date: leg.date,
                    amount: leg.amount,
                    kind: 'external',
                    estimated: legs.length !== 1 || leg.complete !== true,
                });
            }
        }
    }

    return {
        openingBalances: openingBalances.sort((a, b) => a.date.localeCompare(b.date)),
        flows: flows.sort((a, b) => a.date.localeCompare(b.date)),
        unmeasuredAssetIds,
        inTransitValueAt(date: string): number {
            const day = date.slice(0, 10);
            return inTransit.reduce(
                (value, movement) =>
                    value +
                    (movement.departure <= day && day < movement.arrival ? movement.amount : 0),
                0
            );
        },
    };
}
