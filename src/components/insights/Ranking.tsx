import PersonBadge from '../PersonBadge';
import { Link } from 'react-router-dom';
import { generateAssetUrl } from '../../utils/navigation';
import { useSettings } from '../../contexts/SettingsContext';
import { ChartCard, SegmentedControl } from '../ChartControls';
import { useState, useRef, useEffect } from 'react';
import { rankAssets, type Report } from '../../utils/insights';
import { describeReturnQuality } from '../../utils/performance';
import type { Person } from '../../types';
import AssetHeatmap from '../AssetHeatmap';
import { useReportFormat } from './useReportFormat';
import shared from './Insights.module.css';
import styles from './Ranking.module.css';

const previewCount = 5;
export type RankingUnit = 'currency' | 'percent';
interface RankingProps {
    showOwner: boolean;
    report: Report;
    persons: Person[];
    ranking: RankingUnit;
    setRanking: (unit: RankingUnit) => void;
    onAssetInsights: (id: string) => void;
}

export default function Ranking({
    showOwner,
    report,
    persons,
    ranking,
    setRanking,
    onAssetInsights,
}: RankingProps) {
    const { categories = [] } = useSettings();
    const { money, percent, currency, tone } = useReportFormat();
    const [expanded, setExpanded] = useState(false);
    const [assetId, setAssetId] = useState<string | null>(null);
    const detail = useRef<HTMLElement>(null);
    const pendingFocus = useRef(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const selected = report.assets.find(row => row.asset.id === assetId)?.asset;
    const selectedOwner = persons.find(p => p.id === selected?.ownerId);
    const selectedId = selected?.id;
    useEffect(() => {
        if (selectedId && pendingFocus.current) {
            pendingFocus.current = false;
            detail.current?.focus({ preventScroll: true });
            const rect = detail.current?.getBoundingClientRect();
            if (rect && (rect.top < 0 || rect.bottom > window.innerHeight))
                detail.current?.scrollIntoView?.({ block: 'nearest' });
        }
    }, [selectedId]);

    const monetary = ranking === 'currency';
    const rows = rankAssets(report.assets, monetary ? 'result' : 'periodReturn').map(row => ({
        ...row,
        amount: monetary ? row.result : row.periodReturn,
    }));
    const showingAll = expanded || rows.slice(previewCount).some(row => row.asset.id === assetId);
    const visibleRows = showingAll ? rows : rows.slice(0, previewCount);
    const max = Math.max(0, ...rows.map(row => Math.abs(row.amount ?? 0))) || 1;

    return (
        <>
            <ChartCard label="Performance by Asset">
                <div className={shared.row}>
                    <h2 className={styles.heading}>Performance by Asset</h2>
                    <SegmentedControl
                        label="Ranking unit"
                        options={[currency, '%']}
                        selected={monetary ? currency : '%'}
                        onSelect={v => setRanking(v === '%' ? 'percent' : 'currency')}
                    />
                </div>
                {!rows.length && !report.missingAssets.length ? (
                    <p>No assets in this period.</p>
                ) : (
                    <>
                        <small className={styles.scope}>
                            {rows.length} {rows.length === 1 ? 'asset' : 'assets'} · Highest to
                            lowest
                        </small>
                        <ol className={styles.list}>
                            {visibleRows.map(
                                ({ asset, amount, result, quality, reasons, coverage }) => {
                                    const category = categories.find(c => c.key === asset.category);
                                    const owner = persons.find(
                                        person => person.id === asset.ownerId
                                    );
                                    const value = amount ?? 0;

                                    return (
                                        <li key={asset.id}>
                                            <button
                                                className={styles.asset}
                                                title={describeReturnQuality(quality, reasons)}
                                                aria-description={describeReturnQuality(
                                                    quality,
                                                    reasons
                                                )}
                                                aria-expanded={assetId === asset.id}
                                                onClick={event => {
                                                    trigger.current = event.currentTarget;
                                                    pendingFocus.current = assetId !== asset.id;
                                                    setAssetId(
                                                        asset.id === assetId ? null : asset.id
                                                    );
                                                }}
                                            >
                                                <span>
                                                    <span
                                                        className={styles.dot}
                                                        title={category?.label ?? asset.category}
                                                        style={{ backgroundColor: category?.color }}
                                                    />
                                                    <span className={styles.name}>
                                                        {asset.name}
                                                    </span>
                                                    {showOwner && owner && (
                                                        <span className={styles.owner}>
                                                            <PersonBadge name={owner.name} />
                                                        </span>
                                                    )}
                                                    {quality === 'unavailable' && (
                                                        <small>Unavailable</small>
                                                    )}
                                                    {coverage[0]?.closingValuationDate && (
                                                        <small>
                                                            Valued{' '}
                                                            {coverage[0].closingValuationDate}
                                                        </small>
                                                    )}
                                                </span>
                                                <span className={styles.axis} aria-hidden="true">
                                                    <span
                                                        style={{
                                                            width:
                                                                (Math.abs(value) / max) * 50 + '%',
                                                            left: value >= 0 ? '50%' : undefined,
                                                            right: value < 0 ? '50%' : undefined,
                                                            backgroundColor:
                                                                value < 0
                                                                    ? 'var(--text-loss)'
                                                                    : 'var(--accent-green)',
                                                        }}
                                                    />
                                                </span>
                                                <strong className={tone(value)}>
                                                    {monetary
                                                        ? money(result, true)
                                                        : percent(amount)}
                                                </strong>
                                            </button>
                                        </li>
                                    );
                                }
                            )}
                            {report.missingAssets.map(asset => (
                                <li key={asset.id}>
                                    <span>{asset.name} · Unavailable (no valuation)</span>
                                </li>
                            ))}
                        </ol>
                        {rows.length > previewCount && (
                            <button
                                className={shared.action}
                                aria-expanded={showingAll}
                                onClick={() => {
                                    if (
                                        showingAll &&
                                        rows
                                            .slice(previewCount)
                                            .some(row => row.asset.id === assetId)
                                    )
                                        setAssetId(null);
                                    setExpanded(!showingAll);
                                }}
                            >
                                {showingAll ? 'Show fewer' : 'Show all ' + rows.length + ' assets'}
                            </button>
                        )}
                    </>
                )}
            </ChartCard>
            {selected && (
                <section
                    className={styles.detail}
                    tabIndex={-1}
                    ref={detail}
                    aria-label="Asset heatmap"
                >
                    <div className={shared.row}>
                        <h2>{selected.name}</h2>
                        {selectedOwner && (
                            <Link to={generateAssetUrl(selectedOwner.name, selected.name)}>
                                View asset details
                            </Link>
                        )}
                        <button
                            className={shared.action}
                            onClick={() => onAssetInsights(selected.id)}
                        >
                            View asset insights
                        </button>
                        <div>
                            <button
                                className={shared.action}
                                onClick={() => {
                                    setAssetId(null);
                                    trigger.current?.focus();
                                }}
                            >
                                Close heatmap
                            </button>
                        </div>
                    </div>
                    <AssetHeatmap asset={selected} />
                </section>
            )}
        </>
    );
}
