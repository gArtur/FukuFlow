import { cx } from '../../utils/cx';
import { ChartCard, SegmentedControl, ViewTabs } from '../ChartControls';
import ValuationStatus from './ValuationStatus';
import { useState, useMemo } from 'react';

import type { Asset, Person, TimeRange } from '../../types';
import FamilyFilter, { type OwnerSelection } from '../FamilyFilter';
import {
    createReportLookup,
    reportDate,
    currentPeriod,
    periodLabel,
    shiftPeriod,
    units,
    monthsPerUnit,
} from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import ReportSettings from './ReportSettings';
import { loadPreferences, type Preferences } from './preferences';
import { normalizeRange, periodStart, historyStart, type DateRange } from '../../utils/dateRange';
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
            -Math.max(60 / monthsPerUnit[unit], Math.min(preferences.offset, 120)),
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
    }, [assets, current, unit, preferences.offset]);

    const custom =
        range === 'Custom' && preferences.customRange
            ? normalizeRange(
                  preferences.customRange,
                  { from: periods.at(-1)! + '-01', to: current + '-01' },
                  unit
              )
            : undefined;
    const reportingPeriods = custom
        ? periods.filter(p => p + '-01' >= custom.from && p + '-01' <= custom.to)
        : periods;
    const preferredPeriod = periods[preferences.offset] ?? periods[1] ?? current;
    const period = reportingPeriods.includes(preferredPeriod)
        ? preferredPeriod
        : reportingPeriods[0];
    function update(changes: Partial<Preferences>) {
        setPreferences(previous => ({ ...previous, ...changes }));
    }
    function setPeriod(value: string) {
        update({ offset: periods.indexOf(value) });
    }
    function setTrendsRange(value: TimeRange, customRange?: DateRange) {
        const selected =
            customRange && (period + '-01' < customRange.from || period + '-01' > customRange.to)
                ? (periods.find(
                      p => p + '-01' >= customRange.from && p + '-01' <= customRange.to
                  ) ?? period)
                : period;
        update({ range: value, customRange, offset: periods.indexOf(selected) });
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
                    <div className={cx(styles.controls, 'time-range-tabs')}>
                        <button
                            aria-label="Previous period"
                            disabled={period === reportingPeriods.at(-1)}
                            onClick={() => setPeriod(shiftPeriod(period, -1, unit))}
                        >
                            ‹
                        </button>
                        <select
                            aria-label="Period"
                            value={period}
                            onChange={event => setPeriod(event.target.value)}
                        >
                            {reportingPeriods.map(p => (
                                <option key={p} value={p}>
                                    {periodLabel(p, unit)}
                                </option>
                            ))}
                        </select>
                        <button
                            aria-label="Next period"
                            disabled={period === reportingPeriods[0]}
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
                            if (value !== unit) {
                                const customRange =
                                    preferences.customRange &&
                                    normalizeRange(
                                        preferences.customRange,
                                        { from: periods.at(-1)! + '-01', to: today },
                                        value
                                    );
                                update({
                                    unit: value,
                                    offset: 1,
                                    pinned: null,
                                    customRange,
                                    range: value === 'Year' && range === '6M' ? '1Y' : range,
                                });
                            }
                        }}
                    />
                </div>
            </div>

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
                                    <div
                                        className={styles.amount}
                                        aria-label="Change in Total Worth"
                                    >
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
                                <dl className={styles.stats}>
                                    <div>
                                        <dt>Opening</dt>
                                        <dd>{money(report.opening)}</dd>
                                    </div>
                                    <div>
                                        <dt>Investment Changes</dt>
                                        <dd className={styles.flow}>{money(report.net, true)}</dd>
                                    </div>
                                    <div>
                                        <dt>Gain/Loss</dt>
                                        <dd className={tone(report.result)}>
                                            {money(report.result, true)}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Closing</dt>
                                        <dd>{money(report.closing)}</dd>
                                    </div>
                                </dl>
                            )}
                        </>
                    )}
                    <ValuationStatus report={report} />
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
            <Compare
                pinned={preferences.pinned}
                setPinned={pinned => update({ pinned })}
                visible={compare}
                key={unit}
                reportFor={reportFor}
                report={report}
                periods={periods}
            />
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
                historyFrom={periodStart(historyStart(scopedAssets), unit)}
                unit={unit}
                select={setPeriod}
                range={range}
                customRange={preferences.customRange}
                setRange={setTrendsRange}
            />
            <button
                className={styles.defaultsToggle}
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen(!settingsOpen)}
            >
                Report settings
            </button>
            {settingsOpen && <ReportSettings preferences={preferences} update={setPreferences} />}
        </div>
    );
}
