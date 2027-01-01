import Select from '../Select';
import { cx } from '../../utils/cx';
import { ChartCard, SegmentedControl, ViewTabs } from '../ChartControls';
import ValuationStatus from './ValuationStatus';
import { useMemo, useState, type ReactNode } from 'react';

import type { Asset, Person } from '../../types';
import FamilyFilter, { type OwnerSelection } from '../FamilyFilter';
import { periodLabel, units } from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import ReportSettings from './ReportSettings';
import { useReportNavigation, type ReportPreferencesState } from './useReportNavigation';
import Trends from './Trends';
import KeyInsights from './KeyInsights';
import Waterfall from './Waterfall';
import Ranking from './Ranking';
import Compare from './Compare';
import styles from './Insights.module.css';

type AssetSelection =
    { assetId: string; onAsset: (id: string) => void } | { assetId?: never; onAsset?: never };

export default function Insights({
    assets,
    persons,
    owner,
    onOwner,
    assetId,
    onAsset,
    preferencesState,
    emptyState,
}: {
    assets: Asset[];
    persons: Person[];
    preferencesState?: ReportPreferencesState;
    emptyState?: ReactNode;
} & OwnerSelection &
    AssetSelection) {
    const [localOwner, setLocalOwner] = useState('all');
    const [localAsset, setLocalAsset] = useState('all');
    const personId = owner ?? localOwner;
    const eligibleAssets = useMemo(
        () => assets.filter(asset => personId === 'all' || asset.ownerId === personId),
        [assets, personId]
    );
    const assetOptions = useMemo(() => {
        const owners = new Map(
            persons.map((person, index) => [person.id, { name: person.name, index }])
        );
        return eligibleAssets
            .map(asset => ({ asset, owner: owners.get(asset.ownerId) }))
            .sort(
                (a, b) =>
                    (a.owner?.index ?? persons.length) - (b.owner?.index ?? persons.length) ||
                    a.asset.name.localeCompare(b.asset.name)
            );
    }, [eligibleAssets, persons]);
    const requestedAsset = assetId ?? localAsset;
    const selectedAsset = eligibleAssets.find(asset => asset.id === requestedAsset);
    const scopedAssets = useMemo(
        () => (selectedAsset ? [selectedAsset] : eligibleAssets),
        [eligibleAssets, selectedAsset]
    );
    const { money, percent, tone } = useReportFormat();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const navigation = useReportNavigation(
        assets,
        scopedAssets,
        Boolean(selectedAsset),
        preferencesState
    );
    const {
        preferences,
        update,
        replacePreferences,
        period,
        periods,
        reportingPeriods,
        selectPeriod,
        selectUnit,
        previousPeriod,
        nextPeriod,
        report,
        reportFor,
    } = navigation;
    const { display, compare, unit, view, metric, ranking, pair, limit } = preferences;
    const selectAsset = (id: string) => {
        selectPeriod(period);
        (onAsset ?? setLocalAsset)(id);
    };
    const selectOwner = (id: string) => {
        if (selectedAsset && id !== 'all' && selectedAsset.ownerId !== id) selectAsset('all');
        (onOwner ?? setLocalOwner)(id);
    };

    return (
        <div className={styles.report}>
            <div className={styles.filters}>
                <div className={styles.scopeFilters}>
                    <FamilyFilter persons={persons} selected={personId} onSelect={selectOwner} />
                    <Select
                        className={styles.assetSelect}
                        aria-label="Asset"
                        value={selectedAsset?.id ?? 'all'}
                        onChange={event => selectAsset(event.target.value)}
                    >
                        <option value="all">All assets</option>
                        {assetOptions.map(({ asset, owner }) => (
                            <option key={asset.id} value={asset.id}>
                                {asset.name}
                                {personId === 'all' && owner ? ` (${owner.name})` : ''}
                            </option>
                        ))}
                    </Select>
                </div>
                {!emptyState && (
                    <div className={styles.toolbar}>
                        <div className={cx(styles.controls, 'time-range-tabs')}>
                            <button
                                aria-label="Previous period"
                                disabled={!previousPeriod}
                                onClick={() => previousPeriod && selectPeriod(previousPeriod)}
                            >
                                ‹
                            </button>
                            <Select
                                aria-label="Period"
                                value={period}
                                onChange={event => selectPeriod(event.target.value)}
                            >
                                {reportingPeriods.map(p => (
                                    <option key={p} value={p}>
                                        {periodLabel(p, unit)}
                                    </option>
                                ))}
                            </Select>
                            <button
                                aria-label="Next period"
                                disabled={!nextPeriod}
                                onClick={() => nextPeriod && selectPeriod(nextPeriod)}
                            >
                                ›
                            </button>
                        </div>

                        <SegmentedControl
                            label="Period type"
                            options={units}
                            selected={unit}
                            onSelect={selectUnit}
                        />
                    </div>
                )}
            </div>

            {emptyState ?? (
                <>
                    <div className={cx(styles.overview, selectedAsset && styles.singleAsset)}>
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
                                                <dd className={styles.flow}>
                                                    {money(report.net, true)}
                                                </dd>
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
                        {!selectedAsset && (
                            <Ranking
                                key={personId}
                                showOwner={personId === 'all'}
                                report={report}
                                ranking={ranking}
                                setRanking={value => update({ ranking: value })}
                                persons={persons}
                                onAssetInsights={selectAsset}
                            />
                        )}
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
                        navigation={navigation.trends}
                    />
                    <button
                        className={styles.defaultsToggle}
                        aria-expanded={settingsOpen}
                        onClick={() => setSettingsOpen(!settingsOpen)}
                    >
                        Report settings
                    </button>
                    {settingsOpen && (
                        <ReportSettings
                            preferences={preferences}
                            update={replacePreferences}
                            openingOffsets={
                                preferences.range === 'Custom'
                                    ? reportingPeriods.map(value => periods.indexOf(value))
                                    : Array.from(new Set([1, 0, preferences.offset]))
                            }
                        />
                    )}
                </>
            )}
        </div>
    );
}
