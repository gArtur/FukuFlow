import DateRangePicker from '../DateRangePicker';
import { normalizeRange, resolveRange, periodEnd, type DateRange } from '../../utils/dateRange';
import type { TimeRange } from '../../types';
import HistoryTable from './HistoryTable';
import { ChartCard, ViewTabs, SegmentedControl } from '../ChartControls';
import { useId, useMemo, useState, useRef, useLayoutEffect } from 'react';
import { periodLabel, type Unit, type Report } from '../../utils/insights';
import { Link } from 'react-router-dom';
import { subPeriodReturn } from '../../utils/subPeriodReturn';
import { useReportFormat } from './useReportFormat';
import styles from './Insights.module.css';
import chart from './Trends.module.css';

const metrics = {
    result: 'Gain/Loss',
    net: 'Investment Changes',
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

    period: string;
    periods: string[];
    historyFrom: string;
    unit: Unit;
    select: (period: string) => void;
    range: TimeRange;
    customRange?: DateRange;
    setRange: (range: TimeRange, customRange?: DateRange) => void;
    metric: Metric;
    setMetric: (metric: Metric) => void;
    pair: boolean;
    setPair: (pair: boolean) => void;
}

export default function Trends({
    view,
    setView,
    reportFor,

    period,
    periods,
    historyFrom,
    unit,
    select,
    range,
    customRange,
    setRange,
    metric,
    setMetric,
    pair,
    setPair,
}: Props) {
    // Selecting a report inside the visible window preserves its anchor.
    const [anchor, setAnchor] = useState(period);
    const bounds = {
        from:
            range === 'MAX'
                ? historyFrom < period + '-01'
                    ? historyFrom
                    : period + '-01'
                : periods.at(-1)! + '-01',
        to: periodEnd(periods[0] + '-01', unit),
    };
    const anchored = resolveRange(
        range === 'Custom' ? 'MAX' : range,
        bounds,
        unit,
        periods.includes(anchor) ? anchor + '-01' : period + '-01'
    );
    const inside = period + '-01' >= anchored.from && period + '-01' <= anchored.to;
    if (!inside && range !== 'Custom' && anchor !== period) setAnchor(period);
    const selection =
        range === 'Custom' && customRange
            ? normalizeRange({ from: customRange.from, to: customRange.to }, bounds, unit)
            : inside
              ? anchored
              : resolveRange(range === 'Custom' ? 'MAX' : range, bounds, unit, period + '-01');
    const reports = useMemo(
        () =>
            periods
                .filter(key => key + '-01' >= selection.from && key + '-01' <= selection.to)
                .map(reportFor)
                .reverse(),
        [periods, reportFor, selection.from, selection.to]
    );
    function pick(key: string) {
        setAnchor(periods.find(key => key + '-01' <= selection.to) ?? period);
        select(key);
    }
    return (
        <ChartCard label="Trends">
            <div className={chart.header}>
                <div className={chart.title}>
                    <h2>
                        {{ Month: 'Monthly', Quarter: 'Quarterly', Year: 'Annual' }[unit]} Trends
                    </h2>
                    <Link className={chart.portfolio} to="/heatmap">
                        Portfolio Heatmap
                    </Link>
                </div>
                <ViewTabs label="History view" options={views} selected={view} onSelect={setView} />
            </div>
            <div className={chart.filters}>
                <div className={styles.row}>
                    {view === 'Heatmap' && <small>Sub-period Return</small>}
                    {view === 'Chart' && (
                        <>
                            <SegmentedControl
                                label="Bar mode"
                                options={['One metric', 'Flows + Gain/Loss']}
                                selected={pair ? 'Flows + Gain/Loss' : 'One metric'}
                                onSelect={v => setPair(v === 'Flows + Gain/Loss')}
                            />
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
                </div>
                <DateRangePicker
                    selection={{ ...selection, preset: range }}
                    previewPreset={preset =>
                        resolveRange(
                            preset,
                            {
                                from:
                                    preset === 'MAX'
                                        ? historyFrom < period + '-01'
                                            ? historyFrom
                                            : period + '-01'
                                        : periods.at(-1)! + '-01',
                                to: bounds.to,
                            },
                            unit,
                            period + '-01'
                        )
                    }
                    bounds={bounds}
                    unit={unit}
                    onSelect={value => {
                        setAnchor(period);
                        setRange(value);
                    }}
                    onApply={value => setRange('Custom', value)}
                />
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
        </ChartCard>
    );
}

function TrendChart({
    reports,
    period,
    select,
    pair,
    metric,
}: Pick<Props, 'period' | 'select' | 'pair' | 'metric'> & { reports: Report[] }) {
    const { money, percent, isHidden, currency, tone } = useReportFormat();
    const tooltipId = useId();
    const [hover, setHover] = useState<{ period: string; button: HTMLButtonElement } | null>(null);
    const active = reports.find(r => r.period === hover?.period);
    const container = useRef<HTMLDivElement>(null);
    function reveal(button: HTMLButtonElement, key: string) {
        setHover({ button, period: key });
    }
    const tooltip = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const popup = tooltip.current,
            host = container.current;
        if (!hover || !popup || !host) return;
        const position = () => {
            const rect = hover.button.getBoundingClientRect();
            const bounds = host.getBoundingClientRect();
            const width = popup.offsetWidth;
            const right = rect.right - bounds.left + 8;
            const left = rect.left - bounds.left - width - 8;
            const preferred =
                right + width <= bounds.width ||
                rect.left + rect.width / 2 < bounds.left + bounds.width / 2
                    ? right
                    : left;
            popup.dataset.below = String(
                bounds.top < popup.offsetHeight + 6 &&
                    window.innerHeight - bounds.bottom > bounds.top
            );
            popup.style.left = Math.max(0, Math.min(preferred, bounds.width - width)) + 'px';
        };
        position();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(position);
        observer.observe(popup);
        observer.observe(host);
        return () => observer.disconnect();
    }, [hover, active]);
    const selected = useRef<HTMLButtonElement>(null);
    const plot = useRef<HTMLDivElement>(null);
    const [windowRange, setWindowRange] = useState({ first: 0, last: reports.length - 1 });
    function measureWindow() {
        const el = plot.current;
        if (!el || !el.scrollWidth) return;
        const step = el.scrollWidth / el.childElementCount;
        const first = Math.max(0, Math.round(el.scrollLeft / step));
        const last = Math.min(
            el.childElementCount - 1,
            Math.round((el.scrollLeft + el.clientWidth) / step) - 1
        );
        setWindowRange(current =>
            current.first === first && current.last === last ? current : { first, last }
        );
    }
    function pageBy(direction: number) {
        const el = plot.current;
        if (!el) return;
        el.scrollLeft += direction * el.clientWidth;
    }
    useLayoutEffect(() => {
        const button = selected.current;
        const scroller = plot.current;
        if (!button || !scroller) return;
        const revealSelection = () => {
            // Page by whole periods, including at the narrowest phone widths.
            const width = scroller.clientWidth;
            const count = Math.max(1, Math.floor(width / (width < 400 ? 44 : 52)));
            scroller.style.setProperty('--period-count', String(count));
            const right = button.offsetLeft + button.offsetWidth;
            if (button.offsetLeft < scroller.scrollLeft) scroller.scrollLeft = button.offsetLeft;
            else if (right > scroller.scrollLeft + scroller.clientWidth)
                scroller.scrollLeft = right - scroller.clientWidth;
            measureWindow();
        };
        revealSelection();
        if (typeof ResizeObserver === 'undefined') return;
        // Changing the column width can wrap the date labels and resize the plot.
        let frame = 0;
        const observer = new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(revealSelection);
        });
        observer.observe(scroller);
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
        };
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
    const first = columns[windowRange.first] ?? columns[0];
    const last = columns[windowRange.last] ?? columns[columns.length - 1];
    const scrollable = first !== columns[0] || last !== columns[columns.length - 1];
    const max =
        columns.reduce((m, c) => Math.max(m, ...c.bars.map(b => Math.abs(b.value ?? 0))), 0) || 1;
    return (
        <>
            {pair && (
                <small className={chart.legend}>
                    <span>Investment Changes</span>
                    <span>Gain/Loss</span>
                </small>
            )}
            {scrollable && (
                <div className={chart.window}>
                    <button
                        className={styles.action}
                        disabled={first === columns[0]}
                        aria-label="Earlier periods"
                        onClick={() => pageBy(-1)}
                    >
                        ←
                    </button>
                    <span role="status" aria-label="Visible periods">
                        {periodLabel(first.key, reports[0].unit)} –{' '}
                        {periodLabel(last.key, reports[0].unit)}
                    </span>
                    <button
                        className={styles.action}
                        disabled={last === columns[columns.length - 1]}
                        aria-label="Later periods"
                        onClick={() => pageBy(1)}
                    >
                        →
                    </button>
                </div>
            )}
            <div ref={container} className={chart.chart} onMouseLeave={() => setHover(null)}>
                <div className={chart.axis} aria-hidden="true">
                    {[1, 0.5, 0, -0.5, -1].map(n => (
                        <span key={n} style={{ top: 50 - 48 * n + '%' }}>
                            {!pair && metric === 'periodReturn'
                                ? Number((max * n).toPrecision(3)) + '%'
                                : isHidden
                                  ? '••••'
                                  : new Intl.NumberFormat('en', {
                                        notation: 'compact',
                                        maximumSignificantDigits: 3,
                                    }).format(max * n)}
                        </span>
                    ))}
                </div>
                <div
                    ref={plot}
                    className={chart.plot}
                    onScroll={() => {
                        setHover(null);
                        measureWindow();
                    }}
                >
                    {columns.map(c => (
                        <button
                            key={c.key}
                            ref={c.key === period ? selected : null}
                            aria-pressed={period === c.key}
                            aria-label={c.description}
                            aria-describedby={hover?.period === c.key ? tooltipId : undefined}
                            onMouseEnter={e => reveal(e.currentTarget, c.key)}
                            onFocus={e => reveal(e.currentTarget, c.key)}
                            onBlur={() => setHover(null)}
                            onKeyDown={e => {
                                if (e.key === 'Escape') setHover(null);
                            }}
                            onClick={e => {
                                reveal(e.currentTarget, c.key);
                                select(c.key);
                            }}
                        >
                            <span className={chart.area}>
                                {!c.bars.length || c.bars.every(b => b.value === null)
                                    ? '—'
                                    : c.bars.map(({ key, value }) => (
                                          <span
                                              key={key}
                                              className={
                                                  key === 'net'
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
                            <span>
                                {c.short}
                                {c.provisional ? '*' : ''}
                            </span>
                        </button>
                    ))}
                </div>
                {active && hover && (
                    <div id={tooltipId} role="tooltip" ref={tooltip} className={chart.tooltip}>
                        <strong>
                            {periodLabel(active.period, active.unit)}{' '}
                            {active.provisional ? '· Estimate' : ''}
                        </strong>
                        {active.measured ? (
                            <>
                                {(
                                    [
                                        ['Opening', money(active.opening), undefined],
                                        [
                                            'Investment Changes',
                                            money(active.net, true),
                                            styles.flow,
                                        ],
                                        [
                                            'Gain/Loss',
                                            money(active.result, true),
                                            tone(active.result),
                                        ],
                                        ['Closing', money(active.closing), undefined],
                                        [
                                            'Total change',
                                            money(active.change, true),
                                            tone(active.change),
                                        ],
                                        [
                                            'Period Return',
                                            percent(active.periodReturn),
                                            tone(active.periodReturn),
                                        ],
                                    ] as const
                                ).map(([label, value, color]) => (
                                    <div key={label}>
                                        {label}
                                        <b
                                            className={
                                                isHidden && label !== 'Period Return'
                                                    ? undefined
                                                    : color
                                            }
                                        >
                                            {value}
                                        </b>
                                    </div>
                                ))}
                            </>
                        ) : active.assets.length ? (
                            'No Snapshot'
                        ) : (
                            'No history'
                        )}
                    </div>
                )}
            </div>
            <small>
                {!pair && metric === 'periodReturn' ? '%' : currency} ·{' '}
                {columns.find(c => c.key === period)?.description}
            </small>
            {columns.some(c => c.provisional) && <small> · * Estimate</small>}
        </>
    );
}

type HistoryProps = Pick<Props, 'period' | 'select'> & { reports: Report[] };

function HistoryHeatmap({ reports, period, select }: HistoryProps) {
    const { percent } = useReportFormat();
    return (
        <div className={chart.heat}>
            {reports.map(r => {
                const value =
                    r.periodReturn !== null && r.opening !== null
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
