import type { Report } from '../../utils/insights';
import styles from './Insights.module.css';
import { performanceReasonLabels } from '../../utils/performance';
export default function ValuationStatus({ report }: { report: Report }) {
    const { openingStatus: opening, closingStatus: closing, ongoing } = report;
    const affected = [
        ...report.assets.filter(r => r.estimated).map(r => r.asset),
        ...report.missingAssets,
    ];
    const count = (s: typeof closing) => s.updated + '/' + s.expected;
    const estimated = report.quality === 'estimated' || affected.length > 0;
    const complete = !estimated && closing.expected > 0 && closing.updated === closing.expected;
    return (
        <details className={styles.status} aria-label="Valuation status">
            <summary>
                <svg
                    aria-hidden="true"
                    className={estimated ? styles.warning : complete ? styles.current : undefined}
                    width="16"
                    height="16"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <circle cx="10" cy="10" r="8" />
                    <path
                        d={
                            estimated
                                ? 'M10 6v5m0 3h.01'
                                : complete
                                  ? 'M6 10l3 3 5-6'
                                  : 'M10 5v5l3 2'
                        }
                    />
                </svg>
                <span>
                    {closing.expected
                        ? count(closing) +
                          (closing.expected === 1 ? ' asset updated' : ' assets updated')
                        : 'No valuations due'}
                    {ongoing && ' · Period in progress'}
                    {report.quality === 'unavailable'
                        ? ' · Unavailable' + (estimated ? ' · Estimated valuation' : '')
                        : estimated && ' · Estimated'}
                </span>
            </summary>
            <div>
                Opening {count(opening)} · Closing {count(closing)}
            </div>
            <div>
                Measurement {report.openingDate} – {report.closingDate}
            </div>
            {report.coverage.map(coverage => {
                const asset =
                    report.assets.find(row => row.asset.id === coverage.assetId)?.asset ??
                    report.missingAssets.find(asset => asset.id === coverage.assetId);
                return (
                    asset && (
                        <div key={coverage.assetId}>
                            {asset.name}: {coverage.openingValuationDate ?? 'No opening valuation'}{' '}
                            – {coverage.closingValuationDate ?? 'No closing valuation'}
                        </div>
                    )
                );
            })}
            {report.reasons.map(reason => (
                <div key={reason}>{performanceReasonLabels[reason]}</div>
            ))}
            {affected.length > 0 && (
                <div>Check valuations for {affected.map(a => a.name).join(', ')}</div>
            )}
        </details>
    );
}
