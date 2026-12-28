import { chartDate } from '../utils/dateUtils';
import { cx } from '../utils/cx';
import styles from './SnapshotHistory.module.css';
import type { ValueEntry } from '../types';
import type { EnhancedSnapshot } from '../hooks/useSnapshotHistory';
import type { SnapshotSortColumn, SortDirection } from '../utils/snapshotSort';
import SnapshotActions from './SnapshotActions';
import SnapshotResult from './SnapshotResult';

interface AssetHistoryTableProps {
    history: EnhancedSnapshot[];
    isHidden: boolean;
    formatAmount: (value: number) => string;
    signedAmount: (value: number) => string;
    sortBy: SnapshotSortColumn;
    sortDir: SortDirection;
    onSort: (column: SnapshotSortColumn) => void;
    onEditSnapshot: (snapshot: ValueEntry & { id: number }) => void;
    onDeleteSnapshot: (id: number) => void;
}

interface ColumnDef {
    key: SnapshotSortColumn;
    label: string;
}

const COLUMNS: ColumnDef[] = [
    { key: 'date', label: 'Date' },
    { key: 'value', label: 'Value' },
    { key: 'invested', label: 'Invested' },
    { key: 'periodGL', label: 'Period Gain/Loss' },
    { key: 'ytd', label: 'YTD' },
    { key: 'cumulative', label: 'Lifetime Gain/Loss' },
];

function SortIndicator({ active, dir }: { active: boolean; dir: SortDirection }) {
    if (!active) return null;
    return <span className="asset-sort-arrow">{dir === 'asc' ? '▲' : '▼'}</span>;
}

export default function AssetHistoryTable({
    history,
    isHidden,
    formatAmount,
    signedAmount,
    sortBy,
    sortDir,
    onSort,
    onEditSnapshot,
    onDeleteSnapshot,
}: AssetHistoryTableProps) {
    return (
        <div className="asset-table-wrap history-table-wrap desktop-only">
            <table className={cx('asset-table', styles.table)}>
                <thead>
                    <tr>
                        {COLUMNS.map(col => {
                            const active = sortBy === col.key;
                            return (
                                <th
                                    key={col.key}
                                    aria-sort={
                                        active
                                            ? sortDir === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : 'none'
                                    }
                                >
                                    <button
                                        type="button"
                                        className={`asset-th-btn ${active ? 'active' : ''}`}
                                        onClick={() => onSort(col.key)}
                                    >
                                        {col.label}
                                        <SortIndicator active={active} dir={sortDir} />
                                    </button>
                                </th>
                            );
                        })}
                        <th className="asset-th--action" aria-label="Actions" />
                    </tr>
                </thead>
                <tbody>
                    {history.map((entry, index) => {
                        const snapshotId = entry.id ?? entry.actualIndex;
                        return (
                            <tr
                                key={index}
                                className={`asset-row ${isHidden ? '' : 'clickable'}`}
                                onClick={
                                    isHidden
                                        ? undefined
                                        : () => onEditSnapshot({ ...entry, id: snapshotId })
                                }
                            >
                                <td>
                                    <div style={{ fontWeight: 500 }}>
                                        {chartDate.format(new Date(entry.date))}
                                    </div>
                                    {entry.earlierSameDay && (
                                        <small className={styles.snapshotMeta}>
                                            Earlier same-day valuation
                                        </small>
                                    )}
                                    {entry.flowKind === 'opening' && (
                                        <small className={styles.snapshotMeta}>
                                            {entry.openingCapital == null
                                                ? 'Opening balance · capital unknown'
                                                : 'Opening balance'}
                                        </small>
                                    )}
                                    {entry.flowKind === 'transfer' && (
                                        <small className={styles.snapshotMeta}>
                                            {entry.transferComplete
                                                ? 'Linked transfer'
                                                : 'Incomplete transfer'}
                                        </small>
                                    )}
                                    {!isHidden && entry.notes && (
                                        <div
                                            style={{
                                                fontSize: '12px',
                                                color: 'var(--text-muted)',
                                                maxWidth: '200px',
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                            }}
                                        >
                                            {entry.notes}
                                        </div>
                                    )}
                                </td>
                                <td>{formatAmount(entry.value)}</td>
                                <td>
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                        <span>
                                            {entry.cumInvested === null
                                                ? '—'
                                                : formatAmount(entry.cumInvested)}
                                        </span>
                                        {entry.investmentChange !== undefined &&
                                            entry.investmentChange !== 0 && (
                                                <span
                                                    style={{
                                                        fontSize: '12px',
                                                        color: 'var(--text-flow)',
                                                    }}
                                                >
                                                    {signedAmount(entry.investmentChange)}
                                                </span>
                                            )}
                                    </div>
                                </td>
                                <td>
                                    <SnapshotResult
                                        amount={entry.periodGL}
                                        rate={entry.periodGLPercent}
                                        quality={entry.periodQuality}
                                        reasons={entry.periodReasons}
                                        signedAmount={signedAmount}
                                        stacked
                                    />
                                </td>
                                <td>
                                    <SnapshotResult
                                        amount={entry.ytdGL}
                                        rate={entry.ytdROI}
                                        quality={entry.ytdQuality}
                                        reasons={entry.ytdReasons}
                                        signedAmount={signedAmount}
                                        stacked
                                    />
                                </td>
                                <td>
                                    <SnapshotResult
                                        amount={entry.cumGL}
                                        rate={entry.roi}
                                        signedAmount={signedAmount}
                                        stacked
                                    />
                                </td>
                                <td className="asset-th--action">
                                    <SnapshotActions
                                        isHidden={isHidden}
                                        onEdit={() => onEditSnapshot({ ...entry, id: snapshotId })}
                                        onDelete={() => onDeleteSnapshot(snapshotId)}
                                    />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
