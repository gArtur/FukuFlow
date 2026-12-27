import BackButton from './BackButton';
import type { Asset, Person } from '../types';
import { useSettings } from '../contexts/SettingsContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { chartDate } from '../utils/dateUtils';
import PersonBadge from './PersonBadge';
import summary from './TotalWorthChart.module.css';
import styles from './AssetHero.module.css';
import { computeAssetGain } from '../utils/assetGain';

interface AssetHeroProps {
    asset: Asset;
    owner: Person | undefined;
    onEdit: () => void;
    onDeleteClick: () => void;
}

export default function AssetHero({ asset, owner, onEdit, onDeleteClick }: AssetHeroProps) {
    const { categories } = useSettings();
    const categoryLabel = categories.find(c => c.key === asset.category)?.label || asset.category;

    const { isHidden, formatAmount } = usePrivacy();
    const latestDate = asset.valueHistory.reduce(
        (latest, entry) => (entry.date > latest ? entry.date : latest),
        ''
    );
    const { gain } = computeAssetGain(asset);
    const tone = isHidden || !gain ? undefined : gain > 0 ? summary.gain : summary.loss;

    return (
        <>
            <header className={styles.hero}>
                <BackButton />
                <div className={styles.identity}>
                    <h1>{asset.name}</h1>
                    <div className={styles.metadata}>
                        <PersonBadge name={owner?.name || 'Unknown'} />
                        <span>{categoryLabel}</span>
                    </div>
                </div>
                <div className={styles.actions}>
                    <button
                        onClick={onEdit}
                        disabled={isHidden}
                        title="Edit Asset"
                        data-testid="asset-edit-btn"
                    >
                        <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>{' '}
                        Edit
                    </button>
                    <button
                        onClick={onDeleteClick}
                        disabled={isHidden}
                        aria-label="Delete asset"
                        title="Delete Asset"
                        data-testid="asset-delete-btn"
                    >
                        <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                    </button>
                </div>
            </header>
            <section className="chart-card" aria-label="Latest position">
                <div className={styles.caption}>
                    <h2 className={styles.heading}>Latest position</h2>
                    {latestDate && (
                        <time dateTime={latestDate}>{chartDate.format(new Date(latestDate))}</time>
                    )}
                </div>
                {latestDate ? (
                    <dl className={summary.results}>
                        <div>
                            <dt>Total Worth</dt>
                            <dd>{formatAmount(asset.currentValue)}</dd>
                        </div>
                        <div>
                            <dt>Invested Capital</dt>
                            <dd>{gain === null ? '—' : formatAmount(asset.purchaseAmount)}</dd>
                        </div>
                        <div>
                            <dt>Lifetime Gain/Loss</dt>
                            <dd className={tone}>
                                {!isHidden && gain !== null && gain > 0 ? '+' : ''}
                                {gain === null ? '—' : formatAmount(gain)}
                            </dd>
                        </div>
                    </dl>
                ) : (
                    <p>Add a snapshot to see the latest position.</p>
                )}
            </section>
        </>
    );
}
