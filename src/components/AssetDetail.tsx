import { useMemo, useState } from 'react';
import ConfirmationModal from './ConfirmationModal';
import type { Asset, Person, ValueEntry, TimeRange } from '../types';
import PortfolioDateRange from './PortfolioDateRange';
import dateStyles from './DateRangePicker.module.css';
import TotalWorthChart from './TotalWorthChart';
import AssetHeatmap from './AssetHeatmap';
import { useSettings } from '../contexts/SettingsContext';
import { PortfolioPerformanceProvider } from '../contexts/PortfolioPerformanceContext';
import SnapshotHistory from './SnapshotHistory';
import AssetHero from './AssetHero';
import styles from './AssetHero.module.css';
import { cx } from '../utils/cx';

interface AssetDetailProps {
    asset: Asset;
    persons: Person[];
    onEdit: () => void;
    onInsights: () => void;
    onDelete: () => void;
    onEditSnapshot: (snapshot: ValueEntry & { id: number }) => void;
    onDeleteSnapshot: (id: number) => void;
    onOpenImportModal: () => void;
}

export default function AssetDetail({
    asset,
    persons,
    onEdit,
    onInsights,
    onDelete,
    onEditSnapshot,
    onDeleteSnapshot,
    onOpenImportModal,
}: AssetDetailProps) {
    const { showAssetHeatmap, defaultDateRange, assetsFollowGeneral } = useSettings();
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    // Local time range state for this specific asset's chart
    const [timeRange, setTimeRange] = useState<TimeRange>(defaultDateRange || '1Y');
    const [customStartDate, setCustomStartDate] = useState<string>('');
    const [customEndDate, setCustomEndDate] = useState<string>('');

    // Stable single-asset array so the shared performance source memoizes across renders.
    const chartAssets = useMemo(() => [asset], [asset]);

    const owner = persons.find(p => p.id === asset.ownerId);

    const handleDelete = () => {
        onDelete();
        setShowDeleteConfirm(false);
    };

    return (
        <div className="asset-detail">
            <AssetHero
                asset={asset}
                owner={owner}
                onEdit={onEdit}
                onDeleteClick={() => setShowDeleteConfirm(true)}
            />

            <section className="mb-8" aria-label="Selected period">
                <div className={cx(dateStyles.filterRow, styles.periodHeader)}>
                    <h2 className={styles.heading}>Selected period</h2>
                    <button className={styles.insightsButton} onClick={onInsights}>
                        View Insights
                    </button>
                    <PortfolioDateRange
                        assets={chartAssets}
                        {...{
                            timeRange,
                            setTimeRange,
                            customStartDate,
                            setCustomStartDate,
                            customEndDate,
                            setCustomEndDate,
                        }}
                    />
                </div>
                <PortfolioPerformanceProvider
                    assets={chartAssets}
                    window={{
                        assetsFollowGeneral,
                        timeRange,
                        customStartDate,
                        customEndDate,
                    }}
                >
                    <TotalWorthChart />
                </PortfolioPerformanceProvider>
            </section>

            {/* Monthly Returns Heatmap */}
            {showAssetHeatmap && (
                <div className="mb-8" aria-label="Asset heatmap, full history">
                    <p className={dateStyles.scope}>Full history</p>
                    <AssetHeatmap asset={asset} />
                </div>
            )}

            {/* History List (Unified) */}
            <SnapshotHistory
                asset={asset}
                owner={owner}
                onEditSnapshot={onEditSnapshot}
                onDeleteSnapshot={onDeleteSnapshot}
                onOpenImportModal={onOpenImportModal}
            />

            <ConfirmationModal
                isOpen={showDeleteConfirm}
                onClose={() => setShowDeleteConfirm(false)}
                onConfirm={handleDelete}
                title="Delete Asset?"
                message={`Are you sure you want to delete "${asset.name}"? This action cannot be undone.`}
                confirmLabel="Delete"
                isDangerous={true}
            />
        </div>
    );
}
