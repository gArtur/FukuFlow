import { cx } from '../../utils/cx';
import styles from './HeatmapTooltip.module.css';
import { signedValue } from './heatmapUtils';
import { formatCurrency } from '../../utils';
import { createPortal } from 'react-dom';
import type { TooltipData } from './types';
import { formatFullMonthYear } from '../../utils/dateUtils';
import { describeReturnQuality, performanceReasonLabels } from '../../utils/performance';

interface HeatmapTooltipProps {
    tooltip: TooltipData;
    isHidden: boolean;
    currency: string;
    formatAmount: (amount: number) => string;
    /** On touch/mobile, render as a bottom drawer instead of a floating bubble */
    drawerMode?: boolean;
    onClose?: () => void;
}

/** Shared tooltip content rendered in both floating and drawer modes */
function TooltipContent({
    tooltip,
    isHidden,
    currency,
    formatAmount,
}: Omit<HeatmapTooltipProps, 'drawerMode' | 'onClose'>) {
    const currencySymbol = currency === 'PLN' ? 'zł' : currency === 'USD' ? '$' : currency;
    const hiddenValue = `***** ${currencySymbol}`;

    const amount = (n: number | null) =>
        n === null
            ? '—'
            : isHidden
              ? hiddenValue
              : Number.isInteger(n)
                ? formatAmount(n)
                : formatCurrency(n, currency, 2);
    return (
        <>
            <div className={cx('tooltip-header', styles.header)}>
                <strong>{tooltip.assetName}</strong>
                {tooltip.category && (
                    <span className={cx('tooltip-category', styles.category)}>
                        {tooltip.category}
                    </span>
                )}
            </div>
            <div className="tooltip-month">
                {tooltip.month.length === 4 ? tooltip.month : formatFullMonthYear(tooltip.month)}
            </div>
            {tooltip.missing ? (
                <p>No Snapshot</p>
            ) : (
                <div className="tooltip-stats">
                    <div className="tooltip-row">
                        <span>Start Value:</span>
                        <span>{amount(tooltip.previousValue)}</span>
                    </div>
                    <div className="tooltip-row">
                        <span>End Value:</span>
                        <span>{amount(tooltip.value)}</span>
                    </div>
                    <div className="tooltip-row">
                        <span>Gain/Loss</span>
                        <span className={(tooltip.change ?? 0) >= 0 ? 'gain-text' : 'loss-text'}>
                            {!isHidden && (tooltip.change ?? 0) > 0 ? '+' : ''}
                            {amount(tooltip.change)}
                        </span>
                    </div>
                    <div className="tooltip-row grand-total">
                        <span>Change:</span>
                        <span
                            className={
                                (tooltip.changePercent ?? 0) > 0
                                    ? 'positive'
                                    : (tooltip.changePercent ?? 0) < 0
                                      ? 'negative'
                                      : ''
                            }
                        >
                            {tooltip.changePercent === null
                                ? '—'
                                : signedValue(tooltip.changePercent, 2) + '%'}
                        </span>
                    </div>
                    {tooltip.owner && (
                        <div className="tooltip-row">
                            <span>Owner:</span>
                            <span>{tooltip.owner}</span>
                        </div>
                    )}
                </div>
            )}
            {(tooltip.openingValuationDate || tooltip.closingValuationDate) && (
                <div className={styles.valuationDates}>
                    {tooltip.openingValuationDate && (
                        <span>Opening valuation {tooltip.openingValuationDate}</span>
                    )}
                    {tooltip.closingValuationDate && (
                        <span>Closing valuation {tooltip.closingValuationDate}</span>
                    )}
                </div>
            )}
            {tooltip.quality && tooltip.quality !== 'measured' && (
                <div className={styles.valuationDates}>
                    <span>
                        {tooltip.quality === 'unavailable'
                            ? 'Return unavailable'
                            : 'Estimated return'}
                    </span>
                    {tooltip.reasons?.map(reason => (
                        <span key={reason}>{performanceReasonLabels[reason]}</span>
                    ))}
                </div>
            )}
        </>
    );
}

export default function HeatmapTooltip({
    tooltip,
    isHidden,
    currency,
    formatAmount,
    drawerMode = false,
    onClose,
}: HeatmapTooltipProps) {
    const contentProps = { tooltip, isHidden, currency, formatAmount };

    if (drawerMode) {
        return createPortal(
            <>
                {/* Backdrop */}
                <div className="heatmap-drawer-backdrop" onClick={onClose} />
                <div
                    className={cx('heatmap-tooltip-drawer', styles.tooltip)}
                    role="tooltip"
                    aria-description={describeReturnQuality(tooltip.quality, tooltip.reasons)}
                >
                    <button type="button" className="btn-secondary" onClick={onClose}>
                        Close
                    </button>
                    <TooltipContent {...contentProps} />
                </div>
            </>,
            document.body
        );
    }

    return createPortal(
        <div
            className={cx('heatmap-tooltip', styles.tooltip, styles.floating)}
            role="tooltip"
            aria-description={describeReturnQuality(tooltip.quality, tooltip.reasons)}
            style={{
                left: Math.max(148, Math.min(window.innerWidth - 148, tooltip.x)),
                top: tooltip.y < window.innerHeight / 2 ? tooltip.y + 80 : tooltip.y,
                transform:
                    tooltip.y < window.innerHeight / 2
                        ? 'translateX(-50%)'
                        : 'translate(-50%, -100%)',
            }}
        >
            <TooltipContent {...contentProps} />
        </div>,
        document.body
    );
}
