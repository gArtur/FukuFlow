import { Fragment, useState } from 'react';
import { periodLabel, type Report } from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import chart from './Trends.module.css';
import styles from './Insights.module.css';

const columns = {
    period: 'Period',
    net: 'Net changes',
    result: 'Gain / Loss',
    periodReturn: 'Period Return',
    change: 'Total change',
};
type Column = keyof typeof columns;
export default function HistoryTable({
    reports,
    period,
    select,
}: {
    reports: Report[];
    period: string;
    select: (key: string) => void;
}) {
    const { money, percent } = useReportFormat();
    const [sort, setSort] = useState<{ key: Column; desc: boolean }>({ key: 'period', desc: true });
    const [expanded, setExpanded] = useState<string | null>(null);
    const rows = [...reports].sort((a, b) => {
        const value = (r: Report) => (sort.key === 'period' || r.measured ? r[sort.key] : null);
        const x = value(a),
            y = value(b);
        if (x === y) return b.period.localeCompare(a.period);
        if (x === null) return 1;
        if (y === null) return -1;
        return (x < y ? -1 : 1) * (sort.desc ? -1 : 1);
    });
    const tone = (n: number | null) => (!n ? undefined : n > 0 ? styles.positive : styles.negative);
    return (
        <div className={chart.tableWrap}>
            <table>
                <thead>
                    <tr>
                        {(Object.keys(columns) as Column[]).map(key => (
                            <th
                                key={key}
                                className={
                                    key === 'net' || key === 'change' ? chart.secondary : undefined
                                }
                                aria-sort={
                                    sort.key === key
                                        ? sort.desc
                                            ? 'descending'
                                            : 'ascending'
                                        : 'none'
                                }
                            >
                                <button
                                    onClick={() =>
                                        setSort({ key, desc: sort.key !== key || !sort.desc })
                                    }
                                >
                                    {columns[key]}
                                    {sort.key === key && (
                                        <span aria-hidden="true">{sort.desc ? ' ↓' : ' ↑'}</span>
                                    )}
                                </button>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(r => (
                        <Fragment key={r.period}>
                            <tr onClick={() => select(r.period)}>
                                <th scope="row">
                                    {r.measured && (
                                        <button
                                            className={chart.mobile}
                                            aria-label="More metrics"
                                            aria-expanded={expanded === r.period}
                                            onClick={e => {
                                                e.stopPropagation();
                                                setExpanded(
                                                    expanded === r.period ? null : r.period
                                                );
                                            }}
                                        >
                                            {expanded === r.period ? '−' : '+'}
                                        </button>
                                    )}
                                    <button aria-pressed={r.period === period}>
                                        {periodLabel(r.period, r.unit)}
                                        {r.provisional ? ' *' : ''}
                                    </button>
                                </th>
                                {r.measured ? (
                                    <>
                                        <td className={chart.secondary + ' ' + styles.flow}>
                                            {money(r.net, true)}
                                        </td>
                                        <td className={tone(r.result)}>{money(r.result, true)}</td>
                                        <td className={tone(r.periodReturn)}>
                                            {percent(r.periodReturn)}
                                        </td>
                                        <td className={chart.secondary}>{money(r.change, true)}</td>
                                    </>
                                ) : (
                                    <td colSpan={4}>
                                        {r.assets.length ? 'No Snapshot' : 'No history'}
                                    </td>
                                )}
                            </tr>
                            {expanded === r.period && r.measured && (
                                <tr className={chart.mobile}>
                                    <td colSpan={3}>
                                        Net changes {money(r.net, true)} · Total change{' '}
                                        {money(r.change, true)}
                                    </td>
                                </tr>
                            )}
                        </Fragment>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
