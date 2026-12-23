import { useMemo, useState, useRef, useLayoutEffect } from 'react';
import { periodLabel, type Unit, type Report } from '../../utils/insights';
import { Link } from 'react-router-dom';
import { subPeriodReturn } from '../../utils/subPeriodReturn';
import { useReportFormat } from './useReportFormat';
import styles from './Insights.module.css';
import chart from './Trends.module.css';

const metrics = {
    result: 'Investment result',
    net: 'Net Investment Changes',
    change: 'Change in Total Worth',
    periodReturn: 'Period Return',
};
export type Metric = keyof typeof metrics;

const views = ['Chart', 'Table', 'Heatmap'] as const;
export type HistoryView = (typeof views)[number];
interface Props {
    view: HistoryView;
    setView: (view: HistoryView) => void;
    reportFor: (period: string) => Report;
    personId: string;
    period: string;
    periods: string[];
    unit: Unit;
    select: (period: string) => void;
    range: number;
    setRange: (range: number) => void;
    metric: Metric;
    setMetric: (metric: Metric) => void;
    pair: boolean;
    setPair: (pair: boolean) => void;
}

export default function Trends({
    view,
    setView,
    reportFor,
    personId,
    period,
    periods,
    unit,
    select,
    range,
    setRange,
    metric,
    setMetric,
    pair,
    setPair,
}: Props) {
    // Preserve the window when the user selects an older bar within it.
    const [end, setEnd] = useState(period);
    const index = periods.indexOf(period);
    const anchor = periods.indexOf(end);
    const start = Math.min(
        Math.max(0, periods.length - range),
        anchor < 0 || index < anchor || index >= anchor + range ? index : anchor
    );
    const reports = useMemo(() => {
        const keys = range ? periods.slice(start, start + range) : periods;
        return keys.map(reportFor).reverse();
    }, [reportFor, periods, range, start]);
    function pick(key: string) {
        setEnd(periods[start]);
        select(key);
    }
    return (
        <section className={styles.panel} aria-label="Trends">
            <div className={chart.header}>
                <h2>{{ Month: 'Monthly', Quarter: 'Quarterly', Year: 'Annual' }[unit]} Trends</h2>
                <div className={styles.segmented}>
                    {views.map(v => (
                        <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
                            {v}
                        </button>
                    ))}
                </div>
            </div>
            <div className={styles.row}>
                {view === 'Heatmap' && (
                    <>
                        <small>Sub-period Return</small>
                        <Link to="/heatmap" state={{ personId }}>
                            Portfolio Heatmap
                        </Link>
                    </>
                )}
                {view === 'Chart' && (
                    <>
                        <div className={styles.segmented}>
                            <button aria-pressed={!pair} onClick={() => setPair(false)}>
                                Single
                            </button>
                            <button aria-pressed={pair} onClick={() => setPair(true)}>
                                Pair
                            </button>
                        </div>
                        {!pair && (
                            <select
                                aria-label="Metric"
                                value={metric}
                                onChange={e => setMetric(e.target.value as Metric)}
                            >
                                {Object.entries(metrics).map(([key, label]) => (
                                    <option key={key} value={key}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        )}
                    </>
                )}
                <select
                    className={styles.push}
                    aria-label="History"
                    value={range}
                    onChange={e => setRange(Number(e.target.value))}
                >
                    {[6, 12, 24, 0].map(n => (
                        <option key={n} value={n}>
                            {n ? n + ' periods' : 'All history'}
                        </option>
                    ))}
                </select>
            </div>
            {view === 'Heatmap' ? (
                <HistoryHeatmap reports={reports} period={period} select={pick} />
            ) : view === 'Table' ? (
                <HistoryTable reports={reports} period={period} select={pick} />
            ) : (
                <TrendChart
                    reports={reports}
                    period={period}
                    select={pick}
                    pair={pair}
                    metric={metric}
                />
            )}
            {view !== 'Chart' && reports.some(r => r.provisional) && <small>* Estimate</small>}
        </section>
    );
}

function TrendChart({
    reports,
    period,
    select,
    pair,
    metric,
}: Pick<Props, 'period' | 'select' | 'pair' | 'metric'> & { reports: Report[] }) {
    const { money, percent } = useReportFormat();
    const selected = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => {
        const button = selected.current;
        const scroller = button?.parentElement;
        if (!button || !scroller) return;
        const revealSelection = () => {
            const right = button.offsetLeft + button.offsetWidth;
            if (button.offsetLeft < scroller.scrollLeft) scroller.scrollLeft = button.offsetLeft;
            else if (right > scroller.scrollLeft + scroller.clientWidth)
                scroller.scrollLeft = right - scroller.clientWidth;
        };
        revealSelection();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(revealSelection);
        observer.observe(scroller);
        return () => observer.disconnect();
    }, [period, reports]);
    const series: Metric[] = pair ? ['net', 'result'] : [metric];
    const columns = reports.map(r => {
        const label = periodLabel(r.period, r.unit);
        const bars = r.measured
            ? series.map(key => {
                  const value = r[key];
                  return {
                      key,
                      value,
                      text:
                          metrics[key] +
                          ' ' +
                          (value === null
                              ? '—'
                              : key === 'periodReturn'
                                ? percent(value)
                                : money(value, true)),
                  };
              })
            : [];
        return {
            key: r.period,
            provisional: r.provisional,
            short: r.unit === 'Month' ? label.slice(0, 3) + ' ' + label.slice(-2) : label,
            bars,
            description:
                label +
                (r.provisional ? ' · Estimate' : '') +
                ' · ' +
                (bars.map(b => b.text).join(' · ') ||
                    (r.assets.length ? 'No Snapshot' : 'No history')),
        };
    });
    const max =
        columns.reduce((m, c) => Math.max(m, ...c.bars.map(b => Math.abs(b.value ?? 0))), 0) || 1;
    return (
        <>
            {pair && (
                <small className={chart.legend}>
                    <span>Net Investment Changes</span>
                    <span>Investment result</span>
                </small>
            )}
            <div className={chart.plot}>
                {columns.map(c => (
                    <button
                        key={c.key}
                        ref={c.key === period ? selected : null}
                        aria-pressed={period === c.key}
                        aria-label={c.description}
                        title={c.description}
                        onClick={() => select(c.key)}
                    >
                        <span className={chart.area}>
                            {!c.bars.length || c.bars.every(b => b.value === null)
                                ? '—'
                                : c.bars.map(({ key, value }) => (
                                      <span
                                          key={key}
                                          className={
                                              key === 'net' && pair
                                                  ? chart.flow
                                                  : (value ?? 0) < 0
                                                    ? chart.loss
                                                    : chart.gain
                                          }
                                          style={{
                                              height: (Math.abs(value ?? 0) / max) * 48 + '%',
                                              transform:
                                                  (value ?? 0) < 0
                                                      ? 'translateY(50%)'
                                                      : 'translateY(-50%)',
                                          }}
                                      />
                                  ))}
                        </span>
                        {c.short}
                        {c.provisional ? '*' : ''}
                    </button>
                ))}
            </div>
            <small>{columns.find(c => c.key === period)?.description}</small>
            {columns.some(c => c.provisional) && <small> · * Estimate</small>}
        </>
    );
}

type HistoryProps = Pick<Props, 'period' | 'select'> & { reports: Report[] };

function HistoryTable({ reports, period, select }: HistoryProps) {
    const { money, percent } = useReportFormat();
    return (
        <div className={chart.tableWrap}>
            <table>
                <thead>
                    <tr>
                        <th>Period</th>
                        <th>Net Investment Changes</th>
                        <th>Investment result</th>
                        <th>Period Return</th>
                        <th>Change in Total Worth</th>
                    </tr>
                </thead>
                <tbody>
                    {[...reports].reverse().map(r => (
                        <tr key={r.period} onClick={() => select(r.period)}>
                            <th scope="row">
                                <button aria-pressed={r.period === period}>
                                    {periodLabel(r.period, r.unit)}
                                    {r.provisional ? ' *' : ''}
                                </button>
                            </th>
                            {r.measured ? (
                                <>
                                    <td>{money(r.net, true)}</td>
                                    <td>{money(r.result, true)}</td>
                                    <td>{percent(r.periodReturn)}</td>
                                    <td>{money(r.change, true)}</td>
                                </>
                            ) : (
                                <td colSpan={4}>
                                    {r.assets.length ? 'No Snapshot' : 'No history'}
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function HistoryHeatmap({ reports, period, select }: HistoryProps) {
    const { percent } = useReportFormat();
    return (
        <div className={chart.heat}>
            {reports.map(r => {
                const value =
                    r.periodReturn !== null
                        ? subPeriodReturn(r.opening, r.closing, r.net).returnPercent
                        : null;
                return (
                    <button
                        key={r.period}
                        aria-pressed={r.period === period}
                        onClick={() => select(r.period)}
                        className={!value ? undefined : value > 0 ? chart.up : chart.down}
                    >
                        {periodLabel(r.period, r.unit)}
                        {r.provisional ? ' *' : ''}
                        <strong>{percent(value)}</strong>
                    </button>
                );
            })}
        </div>
    );
}
