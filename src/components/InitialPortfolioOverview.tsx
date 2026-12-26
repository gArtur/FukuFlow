import { ChartCard } from './ChartControls';
import type { PortfolioStats } from '../types';
import { usePrivacy } from '../contexts/PrivacyContext';
import Icon from './Icon';
import styles from './Onboarding.module.css';

export default function InitialPortfolioOverview({
    stats,
    hasValuations,
    hasKnownValue,
    hasAssets,
    onAddSnapshot,
}: {
    stats: PortfolioStats;
    hasValuations: boolean;
    hasKnownValue: boolean;
    hasAssets: boolean;
    onAddSnapshot: () => void;
}) {
    const { formatAmount, isHidden } = usePrivacy();
    const gain = stats.totalGain;
    return (
        <ChartCard testId="total-worth-chart" className={styles.initialOverview}>
            <div className={styles.previewWorth}>
                <span>Total Worth</span>
                <strong data-testid="total-worth-value">
                    {hasKnownValue ? formatAmount(stats.totalValue) : '—'}
                </strong>
            </div>
            <div className={styles.previewLine}>
                <span>Invested Capital</span>
                <strong>{hasKnownValue ? formatAmount(stats.totalInvested) : '—'}</strong>
            </div>
            <div className={styles.previewLine}>
                <span>Gain/Loss</span>
                <strong className={gain > 0 ? styles.gain : gain < 0 ? styles.loss : undefined}>
                    {hasKnownValue ? (gain > 0 && !isHidden ? '+' : '') + formatAmount(gain) : '—'}
                </strong>
            </div>
            <div className={styles.firstValuation}>
                <Icon name={hasValuations ? 'circleCheck' : 'wallet'} size={26} />
                <div>
                    <h2>
                        {hasValuations
                            ? 'Your starting valuation is recorded'
                            : hasAssets
                              ? 'No valuations yet'
                              : 'No assets for this owner'}
                    </h2>
                    <p>
                        {hasValuations
                            ? 'Record another valuation on a later date to track changes and calculate Period Return.'
                            : hasAssets
                              ? 'Record the value of an asset to see your Total Worth.'
                              : 'Add an asset for this owner to start tracking their portfolio.'}
                    </p>
                    <button
                        type="button"
                        className="btn-primary"
                        disabled={isHidden}
                        onClick={onAddSnapshot}
                    >
                        {hasValuations
                            ? 'Add Snapshot'
                            : hasAssets
                              ? 'Add first valuation'
                              : 'Add Asset'}
                    </button>
                </div>
            </div>
        </ChartCard>
    );
}
