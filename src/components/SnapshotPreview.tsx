import { useSettings } from '../contexts/SettingsContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { formatCurrency, formatPercent } from '../utils';
import { performanceReasonLabels } from '../utils/performance';
import type { SnapshotPerformancePreview } from '../utils/previewSnapshot';
import styles from './SnapshotForm.module.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
});

export default function SnapshotPreview({ preview }: { preview: SnapshotPerformancePreview }) {
    const { currency } = useSettings();
    const { isHidden } = usePrivacy();
    const { calculatedGain: gain, gainPercent: rate } = preview;
    const tone = gain === null || gain === 0 ? 'neutral' : gain > 0 ? 'positive' : 'negative';
    const formattedAmount =
        gain === null
            ? '—'
            : isHidden
              ? '••••'
              : `${gain > 0 ? '+' : ''}${formatCurrency(gain, currency, 2)}`;
    const formattedRate = rate === null ? 'Return unavailable' : formatPercent(rate);
    const range = dateFormat.formatRange(
        new Date(preview.openingDate),
        new Date(preview.closingDate)
    );
    return (
        <div
            className={styles.preview}
            data-tone={tone}
            role="status"
            aria-live="polite"
            aria-atomic="true"
        >
            <div className={styles.previewHeading}>
                <span>Estimated preview</span>
                <span>
                    {gain === null
                        ? 'Gain/Loss unavailable'
                        : gain === 0
                          ? 'No change'
                          : gain > 0
                            ? 'Gain'
                            : 'Loss'}
                </span>
            </div>
            <div className={styles.previewMetrics}>
                <strong>{formattedAmount}</strong>
                <span className={rate === null ? styles.unavailable : undefined}>
                    {formattedRate}
                </span>
            </div>
            <p className={styles.previewDate}>{range}</p>
            {(preview.sameDay || preview.reasons.length > 0) && (
                <ul className={styles.previewReasons}>
                    {preview.sameDay && <li>Compared with the previous valuation on this date</li>}
                    {preview.reasons.map(reason => (
                        <li key={reason}>
                            {preview.sameDay && reason === 'non-positive-basis'
                                ? 'The previous valuation must be positive to calculate a return'
                                : performanceReasonLabels[reason]}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
