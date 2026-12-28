import { cx } from '../utils/cx';
import {
    describeReturnQuality,
    type PerformanceReason,
    type PerformanceQuality,
} from '../utils/performance';
import styles from './SnapshotHistory.module.css';

interface Props {
    amount: number | null;
    rate: number | null;
    signedAmount: (value: number) => string;
    quality?: PerformanceQuality;
    reasons?: PerformanceReason[];
    stacked?: boolean;
}

export default function SnapshotResult({
    amount,
    rate,
    signedAmount,
    quality,
    reasons,
    stacked,
}: Props) {
    const tone = amount === null ? undefined : amount >= 0 ? 'text-green' : 'text-red';
    const status =
        quality === 'unavailable' || rate === null
            ? 'Return unavailable'
            : quality === 'estimated' && reasons?.includes('same-day-valuation')
              ? 'Estimated return'
              : undefined;
    const description = describeReturnQuality(rate === null ? 'unavailable' : quality, reasons);
    return (
        <span
            className={cx(tone, stacked && styles.metricStack)}
            title={description}
            aria-description={description}
        >
            <span className={styles.metricAmount}>
                {amount === null ? '—' : signedAmount(amount)}
            </span>{' '}
            <small className={styles.metricRate}>
                {rate === null ? '—' : `${rate > 0 ? '+' : ''}${rate.toFixed(2)}%`}
            </small>
            {status && <small className={styles.metricStatus}>{status}</small>}
        </span>
    );
}
