import { ChartCard, SegmentedControl } from '../ChartControls';

import { periodLabel, shiftPeriod, type Report } from '../../utils/insights';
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
    const selected = pinned && pinned !== period ? pinned : previous;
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
    // An estimate with adequate exposure can still be compared. A missing
    // holding or shortened measurement interval cannot establish a like-for-like delta.
    const comparable =
        columns.every(
            r =>
                r.measured &&
                r.openingStatus.updated === r.openingStatus.expected &&
                r.closingStatus.updated === r.closingStatus.expected &&
                !r.reasons.some(reason =>
                    [
                        'incomplete-scope',
                        'shortened-period',
                        'invalid-data',
                        'missing-opening',
                    ].includes(reason)
                )
        ) && report.ongoing === comparison.ongoing;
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
                <SegmentedControl
                    label="Comparison mode"
                    options={['Previous period', 'Custom period']}
                    selected={pinned ? 'Custom period' : 'Previous period'}
                    onSelect={v => setPinned(v === 'Custom period' ? selected : null)}
                />
                <label>
                    Compare with{' '}
                    <select
                        aria-label="Comparison period"
                        value={selected}
                        onChange={event => setPinned(event.target.value)}
                    >
                        {options.map(p => (
                            <option key={p} value={p}>
                                {periodLabel(p, unit)}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
            {!comparison.assets.length && (
                <p>
                    {selected === previous
                        ? 'No history for the previous period.'
                        : 'No history for the comparison period.'}
                </p>
            )}
            {!comparable && report.measured && comparison.measured && (
                <p>
                    Differences unavailable because the valuation coverage or measurement intervals
                    are not comparable.
                </p>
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
                                        {r.provisional && <small>Provisional</small>}
                                    </>
                                )}
                            </th>
                        ))}
                        <th scope="col">Difference</th>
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
