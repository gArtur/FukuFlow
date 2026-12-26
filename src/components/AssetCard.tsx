import { performanceReasonLabels } from '../utils/performance';
import Icon from './Icon';
import styles from './MyMovers.module.css';
import { hasKnownAssetValue, hasValuationHistory } from '../utils/assetGain';
import { lossColor } from './chartTooltip';
import { cx } from '../utils/cx';
import { useState } from 'react';
import { Line } from 'react-chartjs-2';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
} from 'chart.js';
import type { Asset, Person } from '../types';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useSettings } from '../contexts/SettingsContext';
import { usePortfolioPerformanceContext } from '../contexts/PortfolioPerformanceContext';
import PersonBadge from './PersonBadge';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler);

interface AssetCardProps {
    asset: Asset;
    persons: Person[];
    onCardClick: (asset: Asset) => void;
    onAddSnapshot: (asset: Asset) => void;
}

export default function AssetCard({ asset, persons, onCardClick, onAddSnapshot }: AssetCardProps) {
    const { formatAmount, isHidden } = usePrivacy();
    const { categories, theme } = useSettings();
    const { getAssetGain } = usePortfolioPerformanceContext();
    const [copyStatus, setCopyStatus] = useState('');
    async function copyValue(event: React.MouseEvent) {
        event.stopPropagation();
        if (isHidden) return;
        try {
            await navigator.clipboard.writeText(asset.currentValue.toString());
            setCopyStatus('Copied!');
        } catch {
            setCopyStatus('Copy failed');
        }
        setTimeout(() => setCopyStatus(''), 2000);
    }

    const {
        gain,
        gainPercent: gainPercentValue,
        isPositive,
        quality,
        reasons,
        history: historyToUse,
    } = getAssetGain(asset);
    const gainPercent = gainPercentValue?.toFixed(1);
    const hasValuation = hasKnownAssetValue(asset);
    const hasHistory = hasValuationHistory(asset);

    const owner = persons.find(p => p.id === asset.ownerId);
    const ownerName = owner?.name || 'Unknown';
    const categoryLabel = categories.find(c => c.key === asset.category)?.label || asset.category;

    // Theme-based colors for sparklines to ensure visibility
    const isLight = theme === 'light';
    const isHighContrast = theme === 'high-contrast';

    // In High Contrast, use Cyan for everything. In normal modes, use Green/Red.
    const positiveColor = isHighContrast ? '#00FFFF' : isLight ? '#10B981' : '#00D9A5';
    const negativeColor = isHighContrast ? '#00FFFF' : lossColor();

    const sparklineData = {
        labels: historyToUse.map((_, i) => i.toString()),
        datasets: [
            {
                data: historyToUse.map(h => h.value),
                borderColor: isPositive ? positiveColor : negativeColor,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                backgroundColor: (context: any) => {
                    const ctx = context.chart.ctx;
                    const chartArea = context.chart.chartArea;
                    if (!chartArea) return 'transparent';
                    const gradient = ctx.createLinearGradient(
                        0,
                        chartArea.top,
                        0,
                        chartArea.bottom
                    );
                    const color = isPositive ? positiveColor : negativeColor;

                    gradient.addColorStop(0, color + (isHighContrast ? '99' : '4d'));
                    gradient.addColorStop(1, color + '00');
                    return gradient;
                },
                borderWidth: isHighContrast ? 2.5 : 1.5,
                tension: 0.1,
                pointRadius: 0,
                fill: true,
            },
        ],
    };

    const sparklineOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
            x: { display: false },
            y: { display: false },
        },
        elements: {
            line: { borderCapStyle: 'round' as const },
        },
    };

    const handleAddSnapshot = (e: React.MouseEvent) => {
        e.stopPropagation();
        onAddSnapshot(asset);
    };

    return (
        <div
            className={cx('mover-card clickable', styles.card)}
            onClick={() => onCardClick(asset)}
            data-testid="asset-card"
            data-asset-name={asset.name}
        >
            <div className="mover-header">
                <div className={cx('mover-icon', styles.icon)} aria-hidden="true">
                    {asset.name.charAt(0)}
                </div>
                <div className="mover-info">
                    <button type="button" className={styles.name} aria-label={'Open ' + asset.name}>
                        {asset.name}
                    </button>
                    <div className={cx('mover-meta', styles.meta)}>
                        <span>{categoryLabel}</span>
                        <PersonBadge name={ownerName} className="mover-owner" />
                    </div>
                </div>
                <button
                    className={cx('snapshot-btn', styles.snapshot)}
                    aria-label={'Add snapshot for ' + asset.name}
                    onClick={!isHidden ? handleAddSnapshot : undefined}
                    title={isHidden ? 'Disabled in Private Mode' : 'Add Snapshot'}
                    disabled={isHidden}
                >
                    <Icon name="plus" size={16} />
                </button>
            </div>

            <div className={cx('mover-body', styles.body)}>
                <div className={cx('mover-value-section', styles.valueSection)}>
                    <div className="mover-value">
                        <button
                            type="button"
                            className={styles.copy}
                            aria-label={
                                'Copy value for ' +
                                asset.name +
                                ': ' +
                                formatAmount(asset.currentValue)
                            }
                            title={isHidden ? 'Disabled in Private Mode' : 'Copy value'}
                            onClick={copyValue}
                            disabled={isHidden || !hasValuation}
                        >
                            {hasValuation ? formatAmount(asset.currentValue) : '—'}
                        </button>
                        <span role="status" className={styles.copyStatus}>
                            {!isHidden && copyStatus}
                        </span>
                    </div>
                    {!hasValuation ? (
                        <div className={cx('mover-gain', styles.gain)}>No valuation yet</div>
                    ) : gain === null ? (
                        <div
                            className={cx('mover-gain', styles.gain)}
                            title={reasons
                                .map(reason => performanceReasonLabels[reason])
                                .join('. ')}
                        >
                            Unavailable
                        </div>
                    ) : (
                        <div
                            className={cx(
                                'mover-gain',
                                styles.gain,
                                isPositive ? 'positive' : 'negative'
                            )}
                        >
                            {!isHidden && gain > 0 ? '+' : ''}
                            {formatAmount(gain)}
                            <span
                                className="mover-percent"
                                title={reasons
                                    .map(reason => performanceReasonLabels[reason])
                                    .join('. ')}
                            >
                                {gainPercentValue === null
                                    ? '—'
                                    : `${isPositive ? '+' : ''}${gainPercent}%`}
                            </span>
                            {quality !== 'measured' && (
                                <small
                                    title={reasons
                                        .map(reason => performanceReasonLabels[reason])
                                        .join('. ')}
                                >
                                    {quality === 'estimated' ? 'Estimated' : 'Return unavailable'}
                                </small>
                            )}
                        </div>
                    )}
                </div>
                <div className={cx('mover-sparkline', styles.sparkline)}>
                    {hasHistory && historyToUse.length > 1 && (
                        <Line data={sparklineData} options={sparklineOptions} />
                    )}
                </div>
            </div>
        </div>
    );
}
