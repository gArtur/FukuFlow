import { useState } from 'react';
import type { Asset } from '../../types';
import { buildReport, periodLabel, shiftPeriod, type Report } from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import styles from './Compare.module.css';

interface CompareProps {
    assets: Asset[];
    report: Report;
    periods: string[];
}

export default function Compare({ assets, report, periods }: CompareProps) {
    const { unit, period } = report;
    const { money, percent } = useReportFormat();
    const previous = shiftPeriod(period, -1, unit);
    const [selected, setSelected] = useState(previous);
    const options = periods.filter(p => p !== period);
    if (!options.includes(previous)) options.push(previous);
    const comparison = buildReport(assets, selected, unit);
    const columns = [report, comparison];
    const rows = [
        ['Net Investment Changes', (r: Report) => money(r.net, true)],
        ['Gain/Loss', (r: Report) => money(r.result, true)],
        ['Period Return', (r: Report) => percent(r.periodReturn)],
        ['Change in Total Worth', (r: Report) => money(r.change, true)],
    ] as const;
    return (
        <div className={styles.comparison}>
            <label>
                Compare with{' '}
                <select
                    aria-label="Comparison period"
                    value={selected}
                    onChange={event => setSelected(event.target.value)}
                >
                    {options.map(p => (
                        <option key={p} value={p}>
                            {periodLabel(p, unit)}
                        </option>
                    ))}
                </select>
            </label>
            {!comparison.assets.length && (
                <p>
                    {selected === previous
                        ? 'No history for the previous period.'
                        : 'No history for the comparison period.'}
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
                                ) : r.provisional ? (
                                    <small>Provisional</small>
                                ) : null}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([name, format]) => (
                        <tr key={name}>
                            <th scope="row">{name}</th>
                            {columns.map(r => (
                                <td key={r.period}>{r.assets.length ? format(r) : '—'}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
