import Select from '../Select';
import { ChartCard } from '../ChartControls';

import { periodLabel, shiftPeriod, type Report } from '../../utils/insights';
import { formatFullMonthYear } from '../../utils/dateUtils';
import { useReportFormat } from './useReportFormat';
import styles from './Compare.module.css';

interface CompareProps {
    visible: boolean;
    pinned: string | null;
    setPinned: (value: string | null) => void;
    reportFor: (period: string) => Report;
    report: Report;
    periods: string[];
}

export default function Compare({
    pinned,
    setPinned,
    visible,
    reportFor,
    report,
    periods,
}: CompareProps) {
    const { unit, period } = report;
    const { money, percent, tone } = useReportFormat();
    const previous = shiftPeriod(period, -1, unit);
    if (!visible) return null;
    const customPeriod = pinned && pinned !== period ? pinned : null;
    const selected = customPeriod ?? previous;
    const options = periods.filter(p => p !== period);
    if (!options.includes(previous)) options.push(previous);
    if (pinned && pinned !== period && !options.includes(pinned)) options.push(pinned);
    const comparison = reportFor(selected);
    const columns = [report, comparison];
    const rows = [
        ['Investment Changes', 'net'],
        ['Gain/Loss', 'result'],
        ['Period Return', 'periodReturn'],
        ['Change in Total Worth', 'change'],
    ] as const;
    const samePeriodType = report.ongoing === comparison.ongoing;
    const hasMissingData = columns.some(
        r =>
            r.missingAssets.length > 0 ||
            r.reasons.some(reason =>
                ['incomplete-scope', 'invalid-data', 'missing-opening'].includes(reason)
            )
    );
    const shortened = columns.some(r => r.reasons.includes('shortened-period'));
    const comparable =
        samePeriodType && !hasMissingData && !shortened && columns.every(r => r.measured);
    const estimated = comparable && columns.some(r => r.provisional);
    const valuationNotices = columns.flatMap(r => [
        ...r.missingAssets.flatMap(asset => {
            const months = [
                ...(asset.purchaseDate.slice(0, 7) < r.period ? [shiftPeriod(r.period, -1)] : []),
                r.closingDate.slice(0, 7),
            ];
            return months.map(month => ({
                key: `${asset.id}-${month}`,
                message: `${asset.name} — no valuation recorded for ${formatFullMonthYear(month)}.`,
            }));
        }),
        ...r.assets
            .filter(row => row.valuationOverdue)
            .flatMap(row => {
                const months = [
                    ...(row.openingValuationOverdue ? [shiftPeriod(r.period, -1)] : []),
                    ...(row.closingValuationOverdue ? [r.closingDate.slice(0, 7)] : []),
                ];
                return months.map(month => ({
                    key: `${row.asset.id}-${month}`,
                    message: `${row.asset.name} — missing up-to-date valuation for ${formatFullMonthYear(month)}.`,
                }));
            }),
    ]);
    const missingValuations = [
        ...new Map(valuationNotices.map(notice => [notice.key, notice])).values(),
    ];
    function difference(key: (typeof rows)[number][1]) {
        const a = report[key],
            b = comparison[key];
        if (!comparable || a === null || b === null) return '—';
        return key === 'periodReturn' ? percent(a - b).replace('%', ' pp') : money(a - b, true);
    }
    return (
        <ChartCard label="Compare periods" className={styles.comparison}>
            <div className={styles.actions}>
                <h2>Compare periods</h2>
                <label>
                    Compare with{' '}
                    <Select
                        aria-label="Comparison period"
                        value={customPeriod ?? 'previous'}
                        onChange={event =>
                            setPinned(event.target.value === 'previous' ? null : event.target.value)
                        }
                    >
                        <option value="previous">
                            Previous period ({periodLabel(previous, unit)})
                        </option>
                        {options.map(p => (
                            <option key={p} value={p}>
                                {periodLabel(p, unit)}
                            </option>
                        ))}
                    </Select>
                </label>
            </div>
            {!comparison.assets.length && (
                <p>
                    {selected === previous
                        ? 'No history for the previous period.'
                        : 'No history for the comparison period.'}
                </p>
            )}
            {estimated && (
                <p className={styles.notice}>
                    Estimated comparison. Differences may change when valuations or investment
                    changes are updated.
                </p>
            )}
            {comparable && columns.some(r => r.periodReturn === null) && (
                <p className={styles.notice}>
                    Period Return is unavailable for one or both periods. Other differences are
                    shown when their values are available.
                </p>
            )}
            {!samePeriodType && (
                <p className={styles.notice}>
                    One period is still in progress. Choose two completed periods to compare
                    differences.
                </p>
            )}
            {samePeriodType && hasMissingData && (
                <p className={styles.notice}>
                    Some assets have missing or invalid values. Add the opening or missing
                    valuations to compare these periods.
                </p>
            )}
            {samePeriodType && !hasMissingData && shortened && (
                <p className={styles.notice}>
                    One period starts after its first day. Choose periods with a full history to
                    compare differences.
                </p>
            )}
            {samePeriodType &&
                !hasMissingData &&
                !shortened &&
                columns.some(r => !r.measured && r.assets.length > 0) && (
                    <p className={styles.notice}>
                        At least one period has no new valuations. Add a valuation to compare
                        performance.
                    </p>
                )}
            {missingValuations.length === 1 && (
                <p className={styles.notice}>{missingValuations[0].message}</p>
            )}
            {missingValuations.length > 1 && (
                <details className={styles.valuationDetails}>
                    <summary>Missing or outdated valuations ({missingValuations.length})</summary>
                    <ul>
                        {missingValuations.map(({ key, message }) => (
                            <li key={key}>{message}</li>
                        ))}
                    </ul>
                </details>
            )}
            <table aria-label="Period comparison">
                <thead>
                    <tr>
                        <th scope="col">Metric</th>
                        {columns.map(r => (
                            <th key={r.period} scope="col">
                                {unit === 'Month' ? (
                                    <>
                                        <span className={styles.full}>
                                            {periodLabel(r.period, unit)}
                                        </span>
                                        <span className={styles.compact}>
                                            {periodLabel(r.period, unit).slice(0, 3)}{' '}
                                            {r.period.slice(0, 4)}
                                        </span>
                                    </>
                                ) : (
                                    periodLabel(r.period, unit)
                                )}
                                {!r.assets.length ? (
                                    <small>No history</small>
                                ) : (
                                    <>
                                        {' '}
                                        {!r.measured && <small>No Snapshot</small>}
                                        {r.ongoing ? (
                                            <small>In progress</small>
                                        ) : (
                                            r.provisional && <small>Estimated</small>
                                        )}
                                    </>
                                )}
                            </th>
                        ))}
                        <th scope="col">Difference{estimated && <small>Estimated</small>}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([name, key]) => (
                        <tr key={name}>
                            <th scope="row">{name}</th>
                            {columns.map(r => (
                                <td
                                    key={r.period}
                                    className={
                                        r.measured && (key === 'periodReturn' || key === 'result')
                                            ? tone(r[key])
                                            : undefined
                                    }
                                >
                                    {r.measured
                                        ? key === 'periodReturn'
                                            ? percent(r[key])
                                            : money(r[key], true)
                                        : '—'}
                                </td>
                            ))}
                            <td>{difference(key)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </ChartCard>
    );
}
