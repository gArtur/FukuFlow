import type { Report } from '../../utils/insights';
import styles from './Insights.module.css';
import { performanceReasonLabels } from '../../utils/performance';
export default function ValuationStatus({ report }: { report: Report }) {
    const { openingStatus: opening, closingStatus: closing, ongoing } = report;
    const affected = new Set([
        ...report.assets.filter(row => row.valuationOverdue).map(row => row.asset.id),
        ...report.missingAssets.map(asset => asset.id),
    ]);
    const count = (s: typeof closing) => s.updated + '/' + s.expected;
    const estimated = report.quality === 'estimated' || affected.size > 0;
    const complete =
        affected.size === 0 && closing.expected > 0 && closing.updated === closing.expected;
    return (
        <details className={styles.status} aria-label="Valuation status">
            <summary>
                <svg
                    aria-hidden="true"
                    className={
                        affected.size > 0 ? styles.warning : complete ? styles.current : undefined
                    }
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
                            affected.size > 0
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
                        : 'No valuations needed'}
                    {ongoing && ' · Period in progress'}
                    {report.quality === 'unavailable'
                        ? ' · Return unavailable'
                        : estimated && ' · Estimated'}
                </span>
            </summary>
            <div>
                Up-to-date valuations at start {count(opening)} · At end {count(closing)}
            </div>
            <div>
                Dates used {report.openingDate} – {report.closingDate}
            </div>
            {report.coverage.length > 0 && (
                <table className={styles.valuationDates} aria-label="Asset valuation dates">
                    <thead>
                        <tr>
                            <th scope="col">Asset</th>
                            <th scope="col">Opening</th>
                            <th scope="col">Closing</th>
                        </tr>
                    </thead>
                    <tbody>
                        {report.coverage.map(coverage => {
                            const row = report.assets.find(
                                row => row.asset.id === coverage.assetId
                            );
                            const asset =
                                row?.asset ??
                                report.missingAssets.find(asset => asset.id === coverage.assetId);
                            return (
                                asset && (
                                    <tr key={coverage.assetId}>
                                        <th scope="row">
                                            {asset.name}
                                            {affected.has(asset.id) && (
                                                <span className={styles.valuationWarning}>
                                                    {row?.openingValuationOverdue &&
                                                    row.closingValuationOverdue
                                                        ? 'Update opening and closing values'
                                                        : row?.openingValuationOverdue
                                                          ? 'Update opening value'
                                                          : row?.closingValuationOverdue
                                                            ? 'Update closing value'
                                                            : 'Add a valuation'}
                                                </span>
                                            )}
                                        </th>
                                        <td>{coverage.openingValuationDate ?? 'No valuation'}</td>
                                        <td>{coverage.closingValuationDate ?? 'No valuation'}</td>
                                    </tr>
                                )
                            );
                        })}
                    </tbody>
                </table>
            )}
            {report.reasons.length > 0 && (
                <ul className={styles.valuationReasons}>
                    {report.reasons.map(reason => (
                        <li key={reason}>{performanceReasonLabels[reason]}</li>
                    ))}
                </ul>
            )}
        </details>
    );
}
