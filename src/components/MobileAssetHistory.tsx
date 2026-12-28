import { chartDate } from '../utils/dateUtils';
import { cx } from '../utils/cx';
import { useState } from 'react';
import styles from './SnapshotHistory.module.css';
import type { EnhancedSnapshot } from '../hooks/useSnapshotHistory';
import type { ValueEntry } from '../types';
import SnapshotActions from './SnapshotActions';
import SnapshotResult from './SnapshotResult';

interface MobileAssetHistoryProps {
    history: EnhancedSnapshot[];
    isHidden: boolean;
    formatAmount: (value: number) => string;
    signedAmount: (value: number) => string;
    onEditSnapshot: (snapshot: ValueEntry & { id: number }) => void;
    onDeleteSnapshot: (id: number) => void;
}

export default function MobileAssetHistory({
    history,
    isHidden,
    formatAmount,
    signedAmount,
    onEditSnapshot,
    onDeleteSnapshot,
}: MobileAssetHistoryProps) {
    const [expanded, setExpanded] = useState<number | null>(null);
    return (
        <div className={cx('mobile-only', styles.list)}>
            {history.map(entry => {
                const id = entry.id ?? entry.actualIndex;
                const open = expanded === id;
                return (
                    <div key={id} className={styles.item}>
                        <button
                            type="button"
                            className={styles.toggle}
                            onClick={() => setExpanded(open ? null : id)}
                            aria-expanded={open}
                        >
                            <span>
                                {chartDate.format(new Date(entry.date))}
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
                            </span>
                            <span>
                                <strong>{formatAmount(entry.value)}</strong>
                                <SnapshotResult
                                    amount={entry.periodGL}
                                    rate={entry.periodGLPercent}
                                    quality={entry.periodQuality}
                                    reasons={entry.periodReasons}
                                    signedAmount={signedAmount}
                                />
                            </span>
                            <span aria-hidden="true">{open ? '−' : '+'}</span>
                        </button>
                        {open && (
                            <div className={styles.details}>
                                <dl>
                                    <dt>Invested Capital</dt>
                                    <dd>
                                        {entry.cumInvested === null
                                            ? '—'
                                            : formatAmount(entry.cumInvested)}
                                    </dd>
                                    <dt>Investment Change</dt>
                                    <dd>{signedAmount(entry.investmentChange ?? 0)}</dd>
                                    <dt>Period Gain/Loss</dt>
                                    <dd>
                                        <SnapshotResult
                                            amount={entry.periodGL}
                                            rate={entry.periodGLPercent}
                                            quality={entry.periodQuality}
                                            reasons={entry.periodReasons}
                                            signedAmount={signedAmount}
                                        />
                                    </dd>
                                    <dt>Year to date</dt>
                                    <dd>
                                        <SnapshotResult
                                            amount={entry.ytdGL}
                                            rate={entry.ytdROI}
                                            quality={entry.ytdQuality}
                                            reasons={entry.ytdReasons}
                                            signedAmount={signedAmount}
                                        />
                                    </dd>
                                    <dt>Lifetime Gain/Loss</dt>
                                    <dd>
                                        <SnapshotResult
                                            amount={entry.cumGL}
                                            rate={entry.roi}
                                            signedAmount={signedAmount}
                                        />
                                    </dd>
                                </dl>
                                {!isHidden && entry.notes && <p>{entry.notes}</p>}
                                <SnapshotActions
                                    isHidden={isHidden}
                                    onEdit={() => onEditSnapshot({ ...entry, id })}
                                    onDelete={() => onDeleteSnapshot(id)}
                                />
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
