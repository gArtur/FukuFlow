import type { Asset, PortfolioStats } from '../types';

/**
 * Aggregate a set of assets into the portfolio rollup: Total Worth
 * (sum of currentValue), Invested Capital (sum of purchaseAmount),
 * and the per-category / per-owner Total Worth breakdowns.
 *
 * Period and lifetime returns are calculated from Snapshot history by the shared performance engine.
 */
export function computePortfolioStats(assets: Asset[]): PortfolioStats {
    const stats: PortfolioStats = {
        totalValue: 0,
        totalInvested: 0,
        byCategory: {},
        byOwner: {},
    };

    assets.forEach(asset => {
        stats.totalValue += asset.currentValue;
        stats.totalInvested += asset.purchaseAmount;

        // Handle dynamic categories
        if (typeof stats.byCategory[asset.category] !== 'number') {
            stats.byCategory[asset.category] = 0;
        }
        stats.byCategory[asset.category] += asset.currentValue;

        if (!stats.byOwner[asset.ownerId]) {
            stats.byOwner[asset.ownerId] = 0;
        }
        stats.byOwner[asset.ownerId] += asset.currentValue;
    });

    return stats;
}
