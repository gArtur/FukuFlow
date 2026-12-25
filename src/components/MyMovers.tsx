import { cx } from '../utils/cx';
import { useMemo } from 'react';
import type { Asset, Person } from '../types';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useSettings } from '../contexts/SettingsContext';
import { usePortfolioPerformanceContext } from '../contexts/PortfolioPerformanceContext';
import { useAssetView } from '../hooks/useAssetView';
import { sortAssetRows, type AssetRow } from '../utils/assetSort';
import AssetCard from './AssetCard';
import AssetTable from './AssetTable';
import { formatPortfolioRange } from '../utils/dateUtils';
import styles from './MyMovers.module.css';

interface MyMoversProps {
    assets: Asset[];
    persons: Person[];
    onCardClick: (asset: Asset) => void;
    onAddSnapshot: (asset: Asset) => void;
    onAddAsset: () => void;
    /** Re-open the guided setup wizard (used by the first-run empty state). */
    onStartOnboarding?: () => void;
}

export default function MyMovers({
    assets,
    persons,
    onCardClick,
    onAddSnapshot,
    onAddAsset,
    onStartOnboarding,
}: MyMoversProps) {
    const { categories } = useSettings();
    const { formatAmount, isHidden } = usePrivacy();
    const { getAssetGain, assetWindow } = usePortfolioPerformanceContext();
    const { view, setView, sortBy, sortDir, setSort } = useAssetView();

    const rows = useMemo<AssetRow[]>(() => {
        if (view !== 'table') return [];
        return assets.map(asset => {
            const { gain, gainPercent, isPositive } = getAssetGain(asset);
            const owner = persons.find(p => p.id === asset.ownerId);
            return {
                asset,
                name: asset.name,
                categoryLabel:
                    categories.find(c => c.key === asset.category)?.label || asset.category,
                ownerName: owner?.name || 'Unknown',
                invested: asset.purchaseAmount,
                value: asset.currentValue,
                gain,
                gainPercent,
                isPositive,
            };
        });
    }, [view, assets, persons, categories, getAssetGain]);

    const sortedRows = useMemo(() => sortAssetRows(rows, sortBy, sortDir), [rows, sortBy, sortDir]);

    if (assets.length === 0) {
        return (
            <section className="movers-section">
                <div className={cx('movers-header', styles.header)}>
                    <div className="movers-header-left">
                        <h2 className="movers-title">My Assets</h2>
                        <span className="movers-count">0 assets</span>
                    </div>
                    <button
                        className="add-asset-btn-inline"
                        onClick={onAddAsset}
                        data-testid="add-asset-btn"
                    >
                        <span>+</span> Add Asset
                    </button>
                </div>
                <div className="empty-state">
                    <div className="empty-icon">💰</div>
                    <h3 className="empty-title">No assets yet</h3>
                    <p className="empty-text">
                        Add your first investment with <strong>Add Asset</strong> above
                        {onStartOnboarding ? ', or let the setup guide walk you through it.' : '.'}
                    </p>
                    {onStartOnboarding && (
                        <button
                            className="empty-link-btn"
                            onClick={onStartOnboarding}
                            data-testid="empty-open-guide-btn"
                        >
                            Open the setup guide
                        </button>
                    )}
                </div>
            </section>
        );
    }

    const sortedAssets = [...assets].sort((a, b) => a.name.localeCompare(b.name));

    return (
        <section className="movers-section" aria-label="My Assets">
            <div className={cx('movers-header', styles.header)}>
                <div className="movers-header-left">
                    <h2 className="movers-title">My Assets</h2>
                    <span className="movers-count">
                        {assets.length} {assets.length === 1 ? 'asset' : 'assets'}
                    </span>
                </div>
                <div className={cx('movers-header-right', styles.actions)}>
                    <div className="view-toggle" role="group" aria-label="Asset view">
                        <button
                            className={`view-tab ${view === 'cards' ? 'active' : ''}`}
                            onClick={() => setView('cards')}
                            aria-pressed={view === 'cards'}
                        >
                            Cards
                        </button>
                        <button
                            className={`view-tab ${view === 'table' ? 'active' : ''}`}
                            onClick={() => setView('table')}
                            aria-pressed={view === 'table'}
                        >
                            Table
                        </button>
                    </div>
                    <button
                        className="add-asset-btn-inline"
                        onClick={onAddAsset}
                        data-testid="add-asset-btn"
                    >
                        <span>+</span> Add Asset
                    </button>
                </div>
            </div>

            <p className={styles.range}>
                Gain/Loss · {assetWindow ? 'Dashboard ' + assetWindow.timeRange + ' · ' : ''}
                {assetWindow && assetWindow.timeRange !== 'MAX'
                    ? formatPortfolioRange(assetWindow.startDate, assetWindow.endDate)
                    : 'All history'}
            </p>
            {view === 'cards' ? (
                <div className={styles.grid}>
                    {sortedAssets.map(asset => (
                        <AssetCard
                            key={asset.id}
                            asset={asset}
                            persons={persons}
                            onCardClick={onCardClick}
                            onAddSnapshot={onAddSnapshot}
                        />
                    ))}
                </div>
            ) : (
                <AssetTable
                    rows={sortedRows}
                    sortBy={sortBy}
                    sortDir={sortDir}
                    onSort={setSort}
                    onRowClick={onCardClick}
                    onAddSnapshot={onAddSnapshot}
                    formatAmount={formatAmount}
                    isHidden={isHidden}
                />
            )}
        </section>
    );
}
