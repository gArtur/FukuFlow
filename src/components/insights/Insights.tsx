import { cx } from '../../utils/cx';
import { ChartCard, MetricRow, SegmentedControl, ViewTabs } from '../ChartControls';
import ValuationStatus from './ValuationStatus';
import { useState, useMemo } from 'react';

import type { Asset, Person } from '../../types';
import FamilyFilter, { type OwnerSelection } from '../FamilyFilter';
import {
    createReportLookup,
    reportDate,
    currentPeriod,
    periodLabel,
    shiftPeriod,
    units,
} from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import ReportSettings from './ReportSettings';
import { loadPreferences, type Preferences } from './preferences';
import Trends from './Trends';
import KeyInsights from './KeyInsights';
import Waterfall from './Waterfall';
import Ranking from './Ranking';
import Compare from './Compare';
import styles from './Insights.module.css';

export default function Insights({
    assets,
    persons,
    owner,
    onOwner,
}: {
    assets: Asset[];
    persons: Person[];
} & OwnerSelection) {
    const [localOwner, setLocalOwner] = useState('all');
    const personId = owner ?? localOwner;
    const { money, percent, tone } = useReportFormat();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [preferences, setPreferences] = useState(loadPreferences);
    const { display, compare, unit, view, metric, ranking, pair, range, limit } = preferences;
    const current = currentPeriod(unit);
    const periods = useMemo(() => {
        let earliest = shiftPeriod(
            current,
            -Math.max(12, range, Math.min(preferences.offset, 24)),
            unit
        );
        for (const asset of assets)
            for (const entry of asset.valueHistory) {
                const month = entry.date.slice(0, 7);
                if (month < earliest) earliest = shiftPeriod(month, 0, unit);
            }
        const list = [];
        for (let p = current; p >= earliest; p = shiftPeriod(p, -1, unit)) list.push(p);
        return list;
    }, [assets, current, unit, range, preferences.offset]);

    const period = periods[preferences.offset] ?? periods[1];
    function update(changes: Partial<Preferences>) {
        setPreferences(previous => ({ ...previous, ...changes }));
    }
    function setPeriod(value: string) {
        update({ offset: periods.indexOf(value) });
    }
    const scopedAssets = useMemo(
        () => assets.filter(a => personId === 'all' || a.ownerId === personId),
        [assets, personId]
    );
    const today = reportDate();
    const reportFor = useMemo(
        () => createReportLookup(scopedAssets, unit, today),
        [scopedAssets, unit, today]
    );
    const report = reportFor(period);

    return (
        <div className={styles.report}>
            <div className={styles.filters}>
                <FamilyFilter
                    persons={persons}
                    selected={personId}
                    onSelect={onOwner ?? setLocalOwner}
                />
                <div className={styles.toolbar}>
                    <div className={styles.controls}>
                        <button
                            aria-label="Previous period"
                            disabled={period === periods.at(-1)}
                            onClick={() => setPeriod(shiftPeriod(period, -1, unit))}
                        >
                            ‹
                        </button>
                        <select
                            aria-label="Period"
                            value={period}
                            onChange={event => setPeriod(event.target.value)}
                        >
                            {periods.map(p => (
                                <option key={p} value={p}>
                                    {periodLabel(p, unit)}
                                </option>
                            ))}
                        </select>
                        <button
                            aria-label="Next period"
                            disabled={period === current}
                            onClick={() => setPeriod(shiftPeriod(period, 1, unit))}
                        >
                            ›
                        </button>
                    </div>

                    <SegmentedControl
                        label="Period type"
                        options={units}
                        selected={unit}
                        onSelect={value => {
                            if (value !== unit) update({ unit: value, offset: 1 });
                        }}
                    />
                </div>
                <button
                    className="icon-btn"
                    aria-label="Report settings"
                    title="Report settings"
                    aria-expanded={settingsOpen}
                    onClick={() => setSettingsOpen(!settingsOpen)}
                >
                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                    >
                        <path d="M10 2h4l.6 2.5 2 .9L19 4l2 3.5-1.9 1.8v4.9L21 16l-2 3.5-2.4-1-2 .9L14 22h-4l-.6-2.6-2-.9-2.4 1L3 16l1.9-1.8V9.3L3 7.5 5 4l2.4 1.4 2-.9Z" />
                        <circle cx="12" cy="12" r="3.5" />
                    </svg>
                </button>
            </div>
            {settingsOpen && <ReportSettings preferences={preferences} update={setPreferences} />}

            <div className={styles.overview}>
                <ChartCard label="Summary" className={styles.summary}>
                    <div className={styles.row}>
                        <ViewTabs
                            label="Report view"
                            options={['Summary', 'Waterfall'] as const}
                            selected={display}
                            onSelect={display => update({ display })}
                        />
                        <button
                            className={styles.compare}
                            aria-pressed={compare}
                            onClick={() => update({ compare: !compare })}
                        >
                            Compare
                        </button>
                    </div>

                    {!report.assets.length ? (
                        <p>No Snapshot history for this period.</p>
                    ) : (
                        <>
                            <div className={styles.result}>
                                <div>
                                    <h2>Change in Total Worth</h2>
                                    <div className="chart-value" aria-label="Change in Total Worth">
                                        {money(report.change, true)}
                                    </div>
                                </div>
                                <div className={styles.returnValue}>
                                    <h2>Period Return</h2>
                                    <strong className={tone(report.periodReturn)}>
                                        {percent(report.periodReturn)}
                                    </strong>
                                </div>
                            </div>
                            {display === 'Waterfall' ? (
                                <Waterfall report={report} />
                            ) : (
                                <MetricRow className={styles.stats}>
                                    {(
                                        [
                                            ['Opening', report.opening, ''],
                                            ['Net Changes', report.net, styles.flow],
                                            ['Gain/Loss', report.result, tone(report.result)],
                                            ['Closing', report.closing, ''],
                                        ] as const
                                    ).map(([label, value, color]) => (
                                        <div key={label} className="chart-metric">
                                            <span className="chart-metric-label">{label}</span>
                                            <span className={cx('chart-metric-value', color)}>
                                                {money(
                                                    value,
                                                    label === 'Net Changes' || label === 'Gain/Loss'
                                                )}
                                            </span>
                                        </div>
                                    ))}
                                </MetricRow>
                            )}
                        </>
                    )}
                    <ValuationStatus report={report} />
                    <Compare
                        visible={compare}
                        key={unit}
                        reportFor={reportFor}
                        report={report}
                        periods={periods}
                    />
                    <KeyInsights report={report} reportFor={reportFor} limit={limit} />
                </ChartCard>
                <Ranking
                    key={personId}
                    showOwner={personId === 'all'}
                    report={report}
                    ranking={ranking}
                    setRanking={value => update({ ranking: value })}
                    persons={persons}
                />
            </div>
            <Trends
                view={view}
                setView={value => update({ view: value })}
                metric={metric}
                setMetric={value => update({ metric: value })}
                pair={pair}
                setPair={value => update({ pair: value })}
                reportFor={reportFor}
                period={period}
                periods={periods}
                unit={unit}
                select={setPeriod}
                range={range}
                setRange={value => update({ range: value })}
            />
        </div>
    );
}
