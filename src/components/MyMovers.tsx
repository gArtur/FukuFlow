import Icon from './Icon';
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
import styles from './MyMovers.module.css';

interface MyMoversProps {
    assets: Asset[];
    persons: Person[];
    onCardClick: (asset: Asset) => void;
    onAddSnapshot: (asset: Asset) => void;
    onAddAsset: () => void;
}

export default function MyMovers({
    assets,
    persons,
    onCardClick,
    onAddSnapshot,
    onAddAsset,
}: MyMoversProps) {
    const { categories } = useSettings();
    const { formatAmount, isHidden } = usePrivacy();
    const { getAssetGain, assetWindow } = usePortfolioPerformanceContext();
    const description = assetWindow
        ? 'Period Gain/Loss for the Dashboard range. Latest asset values.'
        : 'Lifetime Gain/Loss. Latest asset values.';
    const { view, setView, sortBy, sortDir, setSort } = useAssetView();

    const rows = useMemo<AssetRow[]>(() => {
        if (view !== 'table') return [];
        return assets.map(asset => {
            const { gain, gainPercent, isPositive, quality, reasons } = getAssetGain(asset);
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
                quality,
                reasons,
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
                        <Icon name="plus" size={16} /> Add Asset
                    </button>
                </div>
                <div className="empty-state">
                    <Icon name="wallet" size={32} className="empty-icon" />
                    <h3 className="empty-title">No assets yet</h3>
                    <p className="empty-text">
                        Add an asset with <strong>Add Asset</strong> above.
                    </p>
                </div>
            </section>
        );
    }

    const sortedAssets = [...assets].sort((a, b) => a.name.localeCompare(b.name));

    return (
        <section className="movers-section" aria-label="My Assets" aria-description={description}>
            <div className={cx('movers-header', styles.header)}>
                <div className="movers-header-left">
                    <h2 className="movers-title" title={description}>
                        My Assets
                    </h2>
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
                        <Icon name="plus" size={16} /> Add Asset
                    </button>
                </div>
            </div>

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
