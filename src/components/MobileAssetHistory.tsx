import { chartDate } from '../utils/dateUtils';
import { cx } from '../utils/cx';
import { useState } from 'react';
import styles from './SnapshotHistory.module.css';
import type { EnhancedSnapshot } from '../hooks/useSnapshotHistory';
import type { ValueEntry } from '../types';
import SnapshotActions from './SnapshotActions';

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
    const percent = (value: number) => (value > 0 ? '+' : '') + value.toFixed(2) + '%';
    const result = (amount: number, rate: number) => (
        <span className={amount >= 0 ? 'text-green' : 'text-red'}>
            {signedAmount(amount)} <small>{percent(rate)}</small>
        </span>
    );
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
                                {entry.flowKind === 'opening' && (
                                    <small>
                                        {entry.openingCapital == null
                                            ? 'Opening balance · capital unknown'
                                            : 'Opening balance'}
                                    </small>
                                )}
                                {entry.flowKind === 'transfer' && (
                                    <small>
                                        {entry.transferComplete
                                            ? 'Linked transfer'
                                            : 'Incomplete transfer'}
                                    </small>
                                )}
                            </span>
                            <span>
                                <strong>{formatAmount(entry.value)}</strong>
                                {result(entry.periodGL, entry.periodGLPercent)}
                            </span>
                            <span aria-hidden="true">{open ? '−' : '+'}</span>
                        </button>
                        {open && (
                            <div className={styles.details}>
                                <dl>
                                    <dt>Invested Capital</dt>
                                    <dd>{formatAmount(entry.cumInvested)}</dd>
                                    <dt>Investment Change</dt>
                                    <dd>{signedAmount(entry.investmentChange ?? 0)}</dd>
                                    <dt>Period Gain/Loss</dt>
                                    <dd>{result(entry.periodGL, entry.periodGLPercent)}</dd>
                                    <dt>Year to date</dt>
                                    <dd>{result(entry.ytdGL, entry.ytdROI)}</dd>
                                    <dt>Cumulative</dt>
                                    <dd>{result(entry.cumGL, entry.roi)}</dd>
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
