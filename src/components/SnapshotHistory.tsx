import Select from './Select';
import styles from './SnapshotHistory.module.css';
import { useMemo, useState } from 'react';
import type { ValueEntry, Asset, Person } from '../types';
import { usePrivacy } from '../contexts/PrivacyContext';
import AssetHistoryTable from './AssetHistoryTable';
import MobileAssetHistory from './MobileAssetHistory';
import PaginationControls from './PaginationControls';
import { useSnapshotHistory } from '../hooks/useSnapshotHistory';
import { sortSnapshots, type SnapshotSortColumn, type SortDirection } from '../utils/snapshotSort';
import { exportSnapshotsToCsv } from '../utils/csvExport';
import ConfirmationModal from './ConfirmationModal';

interface SnapshotHistoryProps {
    asset: Asset;
    owner?: Person;
    onEditSnapshot: (snapshot: ValueEntry & { id: number }) => void;
    onDeleteSnapshot: (id: number) => void;
    onOpenImportModal: () => void;
}

export default function SnapshotHistory({
    asset,
    owner,
    onEditSnapshot,
    onDeleteSnapshot,
    onOpenImportModal,
}: SnapshotHistoryProps) {
    const { formatAmount, isHidden } = usePrivacy();
    const signedAmount = (value: number) =>
        (!isHidden && value > 0 ? '+' : '') + formatAmount(value);

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [size, setSize] = useState(10);

    // Sort state (defaults to most-recent-first, matching the raw history order)
    const [sortBy, setSortBy] = useState<SnapshotSortColumn>('date');
    const [sortDir, setSortDir] = useState<SortDirection>('desc');

    // Delete confirmation state
    const [snapshotToDelete, setSnapshotToDelete] = useState<number | null>(null);

    // Process history to add derived fields (extracted to hook)
    const enhancedHistory = useSnapshotHistory(asset.valueHistory, asset.purchaseDate);

    const sortedHistory = useMemo(
        () => sortSnapshots(enhancedHistory, sortBy, sortDir),
        [enhancedHistory, sortBy, sortDir]
    );

    const handleSort = (column: SnapshotSortColumn) => {
        if (column === sortBy) {
            setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortBy(column);
            setSortDir('desc');
        }
        setCurrentPage(1);
    };

    // Pagination logic
    const perPage = size || Math.max(1, sortedHistory.length);
    const totalPages = Math.max(1, Math.ceil(sortedHistory.length / perPage));
    const page = Math.min(currentPage, totalPages);
    const paginatedHistory = sortedHistory.slice((page - 1) * perPage, page * perPage);
    // CSV Export
    const handleExportCSV = () => {
        exportSnapshotsToCsv(asset.valueHistory, asset.name, owner?.name);
    };

    const handleDeleteClick = (id: number) => {
        setSnapshotToDelete(id);
    };

    const handleConfirmDelete = () => {
        if (snapshotToDelete !== null) {
            onDeleteSnapshot(snapshotToDelete);
            setSnapshotToDelete(null);
        }
    };

    return (
        <section aria-label="Snapshot History" className="movers-section snapshot-history-section">
            <div className={styles.bar}>
                <div className="movers-header-left">
                    <h2 className="movers-title">Snapshot History</h2>
                </div>
                <label className={styles.size}>
                    Rows per page
                    <Select
                        value={size}
                        onChange={event => {
                            setSize(Number(event.target.value));
                            setCurrentPage(1);
                        }}
                    >
                        {[10, 25, 50, 0].map(value => (
                            <option key={value} value={value}>
                                {value || 'All'}
                            </option>
                        ))}
                    </Select>
                </label>
                <div className="movers-header-right">
                    <div className="history-actions-group">
                        <button
                            onClick={handleExportCSV}
                            className="btn-small-outline"
                            disabled={isHidden}
                            title={isHidden ? 'Disabled in Private Mode' : 'Export CSV'}
                            style={isHidden ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
                        >
                            Export CSV
                        </button>
                        <button
                            onClick={onOpenImportModal}
                            className="btn-small-outline"
                            disabled={isHidden}
                            title={isHidden ? 'Disabled in Private Mode' : 'Import CSV'}
                            style={isHidden ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
                        >
                            Import CSV
                        </button>
                    </div>
                </div>
            </div>

            {!sortedHistory.length && <p>No Snapshots yet.</p>}
            <AssetHistoryTable
                history={paginatedHistory}
                isHidden={isHidden}
                formatAmount={formatAmount}
                signedAmount={signedAmount}
                sortBy={sortBy}
                sortDir={sortDir}
                onSort={handleSort}
                onEditSnapshot={onEditSnapshot}
                onDeleteSnapshot={handleDeleteClick}
            />

            <MobileAssetHistory
                history={paginatedHistory}
                isHidden={isHidden}
                formatAmount={formatAmount}
                signedAmount={signedAmount}
                onEditSnapshot={onEditSnapshot}
                onDeleteSnapshot={handleDeleteClick}
            />

            <PaginationControls
                currentPage={page}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
            />

            <ConfirmationModal
                isOpen={snapshotToDelete !== null}
                onClose={() => setSnapshotToDelete(null)}
                onConfirm={handleConfirmDelete}
                title={
                    enhancedHistory.find(entry => entry.id === snapshotToDelete)?.transferId
                        ? 'Delete transfer?'
                        : 'Delete Snapshot?'
                }
                message={
                    enhancedHistory.find(entry => entry.id === snapshotToDelete)?.transferId
                        ? 'Delete both linked snapshots and recalculate both assets?'
                        : 'Are you sure you want to delete this snapshot? This action cannot be undone.'
                }
                confirmLabel="Delete"
                isDangerous={true}
            />
        </section>
    );
}
