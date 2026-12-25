import { useMemo, useState } from 'react';
import ConfirmationModal from './ConfirmationModal';
import type { Asset, Person, ValueEntry, TimeRange } from '../types';
import TotalWorthChart from './TotalWorthChart';
import AssetHeatmap from './AssetHeatmap';
import { useSettings } from '../contexts/SettingsContext';
import { PortfolioPerformanceProvider } from '../contexts/PortfolioPerformanceContext';
import SnapshotHistory from './SnapshotHistory';
import AssetHero from './AssetHero';
import styles from './AssetHero.module.css';

interface AssetDetailProps {
    asset: Asset;
    persons: Person[];
    onEdit: () => void;
    onDelete: () => void;
    onEditSnapshot: (snapshot: ValueEntry & { id: number }) => void;
    onDeleteSnapshot: (id: number) => void;
    onOpenImportModal: () => void;
}

export default function AssetDetail({
    asset,
    persons,
    onEdit,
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
                <h2 className={styles.heading}>Selected period</h2>
                <PortfolioPerformanceProvider
                    assets={chartAssets}
                    window={{
                        assetsFollowGeneral,
                        timeRange,
                        customStartDate,
                        customEndDate,
                    }}
                >
                    <TotalWorthChart
                        timeRange={timeRange}
                        setTimeRange={setTimeRange}
                        customStartDate={customStartDate}
                        setCustomStartDate={setCustomStartDate}
                        customEndDate={customEndDate}
                        setCustomEndDate={setCustomEndDate}
                    />
                </PortfolioPerformanceProvider>
            </section>

            {/* Monthly Returns Heatmap */}
            {showAssetHeatmap && (
                <div className="mb-8">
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
