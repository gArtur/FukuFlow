import { useState, useMemo } from 'react';

import type { Asset, Person } from '../../types';
import { useSettings } from '../../contexts/SettingsContext';
import {
    buildReport,
    currentPeriod,
    periodLabel,
    shiftPeriod,
    units,
    type Unit,
} from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import Trends, { type HistoryView, type Metric } from './Trends';
import KeyInsights from './KeyInsights';
import Waterfall from './Waterfall';
import Ranking, { type RankingUnit } from './Ranking';
import Compare from './Compare';
import styles from './Insights.module.css';

export default function Insights({ assets, persons }: { assets: Asset[]; persons: Person[] }) {
    const { defaultFilter } = useSettings();
    const { money, percent, currency, isHidden } = useReportFormat();
    const [personId, setPersonId] = useState(defaultFilter || 'all');
    const [display, setDisplay] = useState<'Summary' | 'Waterfall'>('Summary');
    const [compare, setCompare] = useState(false);
    const [unit, setUnit] = useState<Unit>('Month');
    const current = currentPeriod(unit);
    const [period, setPeriod] = useState(() => shiftPeriod(current, -1, unit));
    const [view, setView] = useState<HistoryView>('Chart');
    const [metric, setMetric] = useState<Metric>('result');
    const [ranking, setRanking] = useState<RankingUnit>('currency');
    const [pair, setPair] = useState(false);
    const [range, setRange] = useState(12);
    const scopedAssets = useMemo(
        () => assets.filter(a => personId === 'all' || a.ownerId === personId),
        [assets, personId]
    );
    const report = useMemo(
        () => buildReport(scopedAssets, period, unit),
        [scopedAssets, period, unit]
    );
    const periods = useMemo(() => {
        let earliest = shiftPeriod(current, -12, unit);
        for (const asset of assets)
            for (const entry of asset.valueHistory) {
                const month = entry.date.slice(0, 7);
                if (month < earliest) earliest = shiftPeriod(month, 0, unit);
            }
        const list = [];
        for (let p = current; p >= earliest; p = shiftPeriod(p, -1, unit)) list.push(p);
        return list;
    }, [assets, current, unit]);

    const tone = (n: number | null) => (!n ? undefined : n > 0 ? styles.positive : styles.negative);

    return (
        <div className={styles.report}>
            <div className={styles.row}>
                <h1>Insights</h1>
                <select
                    aria-label="Portfolio owner"
                    className={styles.push}
                    value={personId}
                    onChange={event => setPersonId(event.target.value)}
                >
                    <option value="all">Everyone</option>
                    {persons.map(person => (
                        <option key={person.id} value={person.id}>
                            {person.name}
                        </option>
                    ))}
                </select>
            </div>

            <div className={styles.row}>
                <div role="group" aria-label="Period type" className={styles.segmented}>
                    {units.map(option => (
                        <button
                            key={option}
                            aria-pressed={option === unit}
                            onClick={() => {
                                if (option === unit) return;
                                setUnit(option);
                                setPeriod(shiftPeriod(currentPeriod(option), -1, option));
                            }}
                        >
                            {option}
                        </button>
                    ))}
                </div>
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
                <div className={styles.segmented}>
                    <button aria-pressed={compare} onClick={() => setCompare(!compare)}>
                        Compare
                    </button>
                </div>
            </div>

            <section className={styles.panel} aria-label="Summary">
                <div className={styles.row}>
                    <h2>
                        {periodLabel(period, unit)} · {display}
                    </h2>
                    <small className={styles.push}>{currency}</small>
                    <div className={styles.segmented}>
                        {(['Summary', 'Waterfall'] as const).map(mode => (
                            <button
                                key={mode}
                                aria-pressed={display === mode}
                                onClick={() => setDisplay(mode)}
                            >
                                {mode}
                            </button>
                        ))}
                    </div>
                </div>
                <small className={styles.row} role="status" aria-label="Valuation status">
                    {report.ongoing && <strong>Period in progress</strong>}
                    {report.assets.some(row => row.estimated) && (
                        <strong>Estimated from latest Snapshots</strong>
                    )}
                    {report.closingStatus.expected > report.assets.length && (
                        <strong>Missing valuations</strong>
                    )}
                    {report.closingStatus.expected > 0 && !isHidden && (
                        <span>
                            Updated valuations · Opening {report.openingStatus.updated}/
                            {report.openingStatus.expected} · Closing {report.closingStatus.updated}
                            /{report.closingStatus.expected}
                        </span>
                    )}
                </small>
                {!report.assets.length ? (
                    <p>No Snapshot history for this period.</p>
                ) : display === 'Waterfall' ? (
                    <Waterfall report={report} />
                ) : (
                    <dl className={styles.stats}>
                        <div>
                            <dt>Change in Total Worth</dt>
                            <dd className={tone(report.change)}>{money(report.change, true)}</dd>
                            <small>
                                Opening {money(report.opening)} → Closing {money(report.closing)}
                            </small>
                        </div>
                        <div>
                            <dt>Net Investment Changes</dt>
                            <dd>{money(report.net, true)}</dd>
                        </div>
                        <div>
                            <dt>Gain/Loss</dt>
                            <dd className={tone(report.result)}>{money(report.result, true)}</dd>
                        </div>
                        <div>
                            <dt>Period Return</dt>
                            <dd className={tone(report.periodReturn)}>
                                {percent(report.periodReturn)}
                            </dd>
                        </div>
                    </dl>
                )}
                {compare && (
                    <Compare
                        key={unit + period}
                        assets={scopedAssets}
                        report={report}
                        periods={periods}
                    />
                )}
                <KeyInsights report={report} assets={scopedAssets} limit={3} />
            </section>
            <div className={styles.explore}>
                <Trends
                    view={view}
                    setView={setView}
                    metric={metric}
                    setMetric={setMetric}
                    pair={pair}
                    setPair={setPair}
                    assets={scopedAssets}
                    period={period}
                    periods={periods}
                    unit={unit}
                    select={setPeriod}
                    range={range}
                    setRange={setRange}
                />
                <Ranking
                    report={report}
                    ranking={ranking}
                    setRanking={setRanking}
                    persons={persons}
                />
            </div>
        </div>
    );
}
