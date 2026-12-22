import { useState, useRef, useEffect } from 'react';
import type { Report } from '../../utils/insights';
import type { Person } from '../../types';
import AssetHeatmap from '../AssetHeatmap';
import { useReportFormat } from './useReportFormat';
import shared from './Insights.module.css';
import styles from './Ranking.module.css';

export type RankingUnit = 'currency' | 'percent';
interface RankingProps {
    report: Report;
    persons: Person[];
    ranking: RankingUnit;
    setRanking: (unit: RankingUnit) => void;
}

export default function Ranking({ report, persons, ranking, setRanking }: RankingProps) {
    const { money, percent, currency } = useReportFormat();
    const [assetId, setAssetId] = useState<string | null>(null);
    const detail = useRef<HTMLElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const selected = report.assets.find(row => row.asset.id === assetId)?.asset;
    useEffect(() => {
        if (selected) {
            detail.current?.focus({ preventScroll: true });
            detail.current?.scrollIntoView?.({ block: 'center' });
        }
    }, [selected]);

    const monetary = ranking === 'currency';
    const rows = report.assets
        .map(row => ({ ...row, amount: monetary ? row.result : row.periodReturn }))
        .sort((a, b) => (b.amount ?? -Infinity) - (a.amount ?? -Infinity));
    const max = Math.max(0, ...rows.map(row => Math.abs(row.amount ?? 0))) || 1;
    const names = rows.map(row => row.asset.name);

    return (
        <>
            <section aria-label="Performance by Asset" className={shared.panel}>
                <div className={shared.row}>
                    <h2 className={styles.heading}>Performance by Asset</h2>
                    <div className={shared.segmented}>
                        <button onClick={() => setRanking('currency')} aria-pressed={monetary}>
                            {currency}
                        </button>
                        <button onClick={() => setRanking('percent')} aria-pressed={!monetary}>
                            %
                        </button>
                    </div>
                </div>
                {!rows.length ? (
                    <p>No assets in this period.</p>
                ) : (
                    <>
                        <small>Select an asset for its monthly heatmap.</small>
                        <ol className={styles.list}>
                            {rows.map(({ asset, estimated, amount, result }) => {
                                const duplicate =
                                    names.indexOf(asset.name) !== names.lastIndexOf(asset.name);
                                const owner = persons.find(person => person.id === asset.ownerId);
                                const name =
                                    duplicate && owner
                                        ? asset.name + ' · ' + owner.name
                                        : asset.name;
                                const value = amount ?? 0;
                                const tone =
                                    value === 0
                                        ? undefined
                                        : value > 0
                                          ? shared.positive
                                          : shared.negative;
                                return (
                                    <li key={asset.id}>
                                        <button
                                            className={styles.asset}
                                            aria-expanded={assetId === asset.id}
                                            onClick={event => {
                                                trigger.current = event.currentTarget;
                                                setAssetId(asset.id === assetId ? null : asset.id);
                                            }}
                                        >
                                            <span>
                                                {name}
                                                {estimated && <small>Estimated</small>}
                                            </span>
                                            <span className={styles.axis} aria-hidden="true">
                                                <span
                                                    style={{
                                                        width: (Math.abs(value) / max) * 50 + '%',
                                                        left: value >= 0 ? '50%' : undefined,
                                                        right: value < 0 ? '50%' : undefined,
                                                        backgroundColor:
                                                            value < 0
                                                                ? 'var(--accent-red)'
                                                                : 'var(--accent-green)',
                                                    }}
                                                />
                                            </span>
                                            <strong className={tone}>
                                                {monetary ? money(result, true) : percent(amount)}
                                            </strong>
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    </>
                )}
            </section>
            {selected && (
                <section
                    className={styles.detail}
                    tabIndex={-1}
                    ref={detail}
                    aria-label="Asset heatmap"
                >
                    <div className={shared.row}>
                        <h2>{selected.name}</h2>
                        <div className={shared.segmented}>
                            <button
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
