import type { Report } from '../../utils/insights';
import styles from './Insights.module.css';
export default function ValuationStatus({ report }: { report: Report }) {
    const { openingStatus: opening, closingStatus: closing, ongoing } = report;
    const affected = [
        ...report.assets.filter(r => r.estimated).map(r => r.asset),
        ...report.missingAssets,
    ];
    const count = (s: typeof closing) => s.updated + '/' + s.expected;
    return (
        <details className={styles.status} aria-label="Valuation status">
            <summary
                className={
                    affected.length ? styles.warning : ongoing ? styles.caption : styles.current
                }
            >
                {ongoing && 'Period in progress · '}
                {count(closing)} updated{affected.length > 0 && ' · Estimated'}
            </summary>
            <div>
                Opening {count(opening)} · Closing {count(closing)}
            </div>
            {affected.length > 0 && (
                <div>Check valuations for {affected.map(a => a.name).join(', ')}</div>
            )}
        </details>
    );
}
