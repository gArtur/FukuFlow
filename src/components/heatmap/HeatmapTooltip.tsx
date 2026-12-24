import { signedValue } from './heatmapUtils';
import { formatCurrency } from '../../utils';
import { createPortal } from 'react-dom';
import type { TooltipData } from './types';
import { formatFullMonthYear } from '../../utils/dateUtils';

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

    const amount = (n: number) =>
        isHidden
            ? hiddenValue
            : Number.isInteger(n)
              ? formatAmount(n)
              : formatCurrency(n, currency, 2);
    return (
        <>
            <div className="tooltip-header" style={{ flexWrap: 'wrap' }}>
                <strong>{tooltip.assetName}</strong>
                {tooltip.category && (
                    <span className="tooltip-category" style={{ flexShrink: 0, maxWidth: '100%' }}>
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
                        <span className={tooltip.change >= 0 ? 'gain-text' : 'loss-text'}>
                            {!isHidden && tooltip.change > 0 ? '+' : ''}
                            {amount(tooltip.change)}
                        </span>
                    </div>
                    <div className="tooltip-row grand-total">
                        <span>Change:</span>
                        <span
                            className={
                                tooltip.changePercent > 0
                                    ? 'positive'
                                    : tooltip.changePercent < 0
                                      ? 'negative'
                                      : ''
                            }
                        >
                            {signedValue(tooltip.changePercent, 2)}%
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
                    className="heatmap-tooltip-drawer"
                    role="tooltip"
                    style={{ overflowWrap: 'anywhere' }}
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
            className="heatmap-tooltip"
            role="tooltip"
            style={{
                left: Math.max(148, Math.min(window.innerWidth - 148, tooltip.x)),
                width: 280,
                overflowWrap: 'anywhere',
                maxHeight: '45vh',
                overflow: 'auto',
                animation: 'none',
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
