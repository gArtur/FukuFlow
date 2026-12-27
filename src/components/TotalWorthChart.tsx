import RiskCoverage from './RiskCoverage';
import { cx } from '../utils/cx';
import styles from './TotalWorthChart.module.css';
import { chartDate } from '../utils/dateUtils';
import { lossColor, tooltipColor } from './chartTooltip';
import { ChartCard, MetricRow, ViewTabs } from './ChartControls';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useSettings } from '../contexts/SettingsContext';

import { useRef, useEffect, useState, useId } from 'react';
import { Line } from 'react-chartjs-2';
import type { Chart } from 'chart.js';
import { toPeriodReturnSeries, performanceReasonLabels } from '../utils/performance';
import { volatilityCoverageLabel } from '../utils/performanceRisk';
import { usePortfolioPerformanceContext } from '../contexts/PortfolioPerformanceContext';
import { useChartView } from '../hooks/useChartView';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Tooltip,
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

export default function TotalWorthChart() {
    const { theme } = useSettings();
    const { isHidden, formatAmount } = usePrivacy();
    const { portfolio, risk, annualized } = usePortfolioPerformanceContext();
    const [view, setView] = useChartView();
    const [showMetricInformation, setShowMetricInformation] = useState(false);
    const metricInformationId = useId();
    const isPerformance = view === 'performance';
    const axisNumber = new Intl.NumberFormat('en', {
        notation: isPerformance ? 'standard' : 'compact',
        maximumFractionDigits: 6,
        signDisplay: isPerformance ? 'exceptZero' : 'auto',
    });
    const chartRef = useRef<Chart<'line'>>(null);

    // Theme-based colors
    const isHighContrast = theme === 'high-contrast';
    const textColor = theme === 'light' ? '#4B5563' : isHighContrast ? '#ffff00' : '#9CA3AF';
    const gridColor =
        theme === 'light'
            ? 'rgba(0,0,0,0.05)'
            : isHighContrast
              ? 'rgba(255,255,255,0.2)'
              : 'rgba(255,255,255,0.05)';

    // Cleanup chart on unmount to prevent tooltip persistence
    useEffect(() => {
        const chart = chartRef.current;
        return () => {
            if (chart) {
                chart.destroy();
            }
        };
    }, []);

    // Performance comes from the shared PortfolioPerformance source, computed once
    // per (assets, window) and reused by the cards, the table, and this chart.
    const { history, currentValue, calculatedGain, gainPercent: calculatedGainPercent } = portfolio;
    const closingPoint = history.at(-1);
    const noValuation = !closingPoint?.valuationDate || !Number.isFinite(currentValue);

    // Header gain/% come from the same snapshot-history computation the chart plots,
    // in every range (incl. MAX), so the Performance line always lands on the header.
    const displayGain = calculatedGain;
    const displayGainPercent = calculatedGainPercent;

    const unavailable = displayGainPercent === null;
    const formatPercent = (value: number | null) => {
        if (value === null) return '—';
        const sign = value >= 0 ? '+' : '';
        return `${sign}${value.toFixed(2)}%`;
    };

    // Performance view: value line = period return rebased to 0% at the range start,
    // invested line = flat 0% baseline. Total Worth view: both lines in absolute
    // currency. Privacy masks figures separately.
    const performanceData = toPeriodReturnSeries(history);
    const valueData = isPerformance
        ? performanceData
        : history.map(h => (h.valuationDate && Number.isFinite(h.value) ? h.value : null));
    const investedData = isPerformance
        ? history.map(() => 0)
        : history.map(h => (h.valuationDate && Number.isFinite(h.invested) ? h.invested : null));

    // One colour for the whole series, decided by the headline gain/loss: green
    // when up over the selected period, red when down (cyan in high-contrast).
    const isPositiveOverall = displayGain === null || displayGain >= 0;
    const lineColor = isHighContrast ? '#00FFFF' : isPositiveOverall ? '#00D9A5' : lossColor();
    const referenceColor = isHighContrast ? '#FFFF00' : '#3B82F6';
    const seriesLabel = isPerformance ? 'Period Return' : 'Total Worth';
    const referenceLabel = isPerformance ? '0% baseline' : 'Invested Capital';
    const formatPoint = (value: number | null) =>
        value === null ? '—' : isPerformance ? formatPercent(value) : formatAmount(value);
    const tone =
        displayGain === null || displayGain === 0
            ? undefined
            : isPositiveOverall
              ? styles.gain
              : styles.loss;

    function pointGain(index: number, compact = false) {
        const item = history[index];
        if (!item) return '';
        const line = (
            label: string,
            gain: number | null | undefined,
            percent: number | null | undefined
        ) => {
            const heading = label + (compact ? ':\n' : ': ');
            const rate = formatPercent(percent ?? null);
            if (isHidden) return heading + rate;
            const absolute = gain == null ? '—' : (gain > 0 ? '+' : '') + formatAmount(gain);
            return heading + absolute + ' (' + rate + ')';
        };
        const period = line('Period Gain/Loss', item.periodGain, item.periodReturn);
        if (isPerformance) return period;
        return period + '\n' + line('Lifetime Gain/Loss', item.lifetimeGain, item.lifetimeReturn);
    }
    const closingValuationDetails = [];
    if (
        closingPoint?.earliestValuationDate &&
        closingPoint.valuationDate &&
        closingPoint.earliestValuationDate < closingPoint.date
    ) {
        const first = chartDate.format(new Date(closingPoint.earliestValuationDate));
        const last = chartDate.format(new Date(closingPoint.valuationDate));
        closingValuationDetails.push(
            'Valuations as of ' + (first === last ? first : first + ' – ' + last)
        );
    }
    closingValuationDetails.push(
        ...(closingPoint?.reasons ?? []).map(reason => performanceReasonLabels[reason])
    );
    const data = {
        labels: history.map(h => chartDate.format(new Date(h.date))),
        datasets: [
            {
                label: seriesLabel,
                data: valueData,
                borderColor: lineColor, // Cyan in HC; green/red by overall result
                // Gradient fill from the line down to the bottom of the chart:
                // strongest at the top, fading to transparent at the bottom.
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                backgroundColor: (context: any) => {
                    if (isHighContrast) return 'transparent';
                    const { ctx, chartArea } = context.chart;
                    if (!chartArea) return 'transparent';
                    const gradient = ctx.createLinearGradient(
                        0,
                        chartArea.top,
                        0,
                        chartArea.bottom
                    );
                    gradient.addColorStop(0, lineColor + '4d');
                    gradient.addColorStop(1, lineColor + '00');
                    return gradient;
                },
                // Fill from the line down to the bottom of the chart area.
                fill: isHighContrast ? false : 'start',
                tension: 0.1,
                pointRadius: isHighContrast ? 4 : 0,
                pointBackgroundColor: isHighContrast ? '#000' : undefined,
                pointBorderWidth: isHighContrast ? 2 : 0,
                pointHoverRadius: 6,
                pointHoverBackgroundColor: isHighContrast ? '#00FFFF' : lineColor,
                pointHoverBorderColor: '#fff',
                pointHoverBorderWidth: 2,
                borderWidth: isHighContrast ? 3 : 2,
            },
            {
                label: referenceLabel,
                data: investedData,
                borderColor: referenceColor,
                backgroundColor: 'transparent',
                fill: false,
                tension: 0.1,
                pointRadius: isHighContrast ? 4 : 0,
                pointBackgroundColor: isHighContrast ? '#000' : undefined,
                pointBorderWidth: isHighContrast ? 2 : 0,
                pointHoverRadius: 6,
                pointHoverBackgroundColor: referenceColor,
                pointHoverBorderColor: '#fff',
                pointHoverBorderWidth: 2,
                borderWidth: isHighContrast ? 3 : 2,
                borderDash: [5, 5],
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
            intersect: false,
            mode: 'index' as const,
        },

        plugins: {
            legend: { display: false },
            tooltip: {
                enabled: true,
                backgroundColor: tooltipColor('bg'),
                titleColor: tooltipColor('text'),
                bodyColor: tooltipColor('body'),
                borderColor: tooltipColor('border'),
                borderWidth: 1,
                padding: 12,
                cornerRadius: 8,
                bodySpacing: 4,
                footerSpacing: 4,
                footerMarginTop: 4,
                displayColors: false,
                // In Performance view the Invested line is a flat 0% baseline - hide its
                // tooltip row so it doesn't show a redundant "Invested: 0%" every time.
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                filter: (item: any) =>
                    !(
                        isPerformance &&
                        item.datasetIndex === 1 &&
                        performanceData[item.dataIndex] !== null
                    ),
                callbacks: {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    title: (tooltipItems: any) => {
                        if (!tooltipItems || !tooltipItems.length) return '';
                        return chartDate.format(new Date(history[tooltipItems[0].dataIndex].date));
                    },
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    label: (context: any) => {
                        // Only show Value and Invested in labels
                        const index = context.dataIndex;
                        const item = history[index];
                        if (!item) return '';
                        if (context.datasetIndex === 0) {
                            return seriesLabel + ': ' + formatPoint(valueData[index]);
                        } else if (context.datasetIndex === 1) {
                            // Filtered out in Performance view; only reached in Total Worth.
                            return isPerformance
                                ? 'Period Return: —'
                                : referenceLabel +
                                      ': ' +
                                      (item.valuationDate ? formatAmount(item.invested) : '—');
                        }
                        return '';
                    },
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    labelTextColor: (context: any) => {
                        if (isHighContrast && context.datasetIndex === 0) return '#00FFFF';
                        return getComputedStyle(document.documentElement)
                            .getPropertyValue(
                                context.datasetIndex === 0
                                    ? isPositiveOverall
                                        ? '--text-gain'
                                        : '--text-loss'
                                    : '--text-flow'
                            )
                            .trim();
                    },
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    footer: (tooltipItems: any) => {
                        if (!tooltipItems || !tooltipItems.length) return '';
                        const index = tooltipItems[0].dataIndex;
                        return pointGain(index, tooltipItems[0].chart.width < 400);
                    },
                },
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                footerColor: (context: any) => {
                    if (!context.tooltipItems || !context.tooltipItems.length) return '#fff';
                    const index = context.tooltipItems[0].dataIndex;
                    const item = history[index];
                    if (!item) return '#fff';

                    const isPositive = (item.periodGain ?? 0) >= 0;
                    return getComputedStyle(document.documentElement)
                        .getPropertyValue(isPositive ? '--text-gain' : '--text-loss')
                        .trim();
                },
                footerFont: {
                    weight: 'bold' as const,
                },
            },
        },
        scales: {
            x: {
                display: true,
                grid: { display: false },
                ticks: {
                    color: textColor,
                    maxTicksLimit: 6,
                },
                border: { display: false },
            },
            y: {
                display: true,
                grid: {
                    color: gridColor,
                    drawBorder: false,
                },
                ticks: {
                    color: textColor,
                    callback: (value: number | string) => {
                        const num = typeof value === 'string' ? parseFloat(value) : value;
                        if (!isPerformance && isHidden) return '•••';
                        return axisNumber.format(num) + (isPerformance ? '%' : '');
                    },
                },
                border: { display: false },
            },
        },
    };

    return (
        <ChartCard className="total-worth-card" testId="total-worth-chart">
            <div className="chart-header">
                <div className="chart-header-left">
                    <ViewTabs
                        label="Chart view"
                        options={['Total Worth', 'Performance'] as const}
                        selected={isPerformance ? 'Performance' : 'Total Worth'}
                        onSelect={v => setView(v === 'Performance' ? 'performance' : 'totalWorth')}
                        optionId={v =>
                            v === 'Performance' ? 'view-performance' : 'view-total-worth'
                        }
                    />
                </div>
            </div>
            <dl className={styles.results}>
                <div>
                    <dt>Period-end Total Worth</dt>
                    <dd data-testid="total-worth-value">
                        {noValuation ? '—' : formatAmount(currentValue)}
                    </dd>
                </div>
                <div>
                    <dt>Period Gain/Loss</dt>
                    <dd className={tone}>
                        {displayGain === null
                            ? '—'
                            : (!isHidden && displayGain > 0 ? '+' : '') + formatAmount(displayGain)}
                    </dd>
                </div>
                <div>
                    <dt>Period Return</dt>
                    <dd className={tone}>
                        {unavailable ? '—' : formatPercent(displayGainPercent)}
                    </dd>
                </div>
            </dl>
            <div
                className="line-chart-container"
                onMouseLeave={() => {
                    if (chartRef.current) {
                        chartRef.current.setActiveElements([]);
                        chartRef.current.tooltip?.setActiveElements([], { x: 0, y: 0 });
                        chartRef.current.update();
                    }
                }}
            >
                {noValuation ? (
                    <div className="empty-state" role="status">
                        No valuation available by the selected closing day.
                    </div>
                ) : history.length > 1 ? (
                    <Line
                        ref={chartRef}
                        data={data}
                        options={options}
                        role="img"
                        aria-label={[
                            `${seriesLabel}, from ${formatPoint(valueData[0])} to ${formatPoint(valueData[valueData.length - 1])}`,
                            pointGain(history.length - 1),
                            ...closingValuationDetails,
                        ].join('\n')}
                    />
                ) : (
                    <div className="empty-state">
                        <p className="empty-text">
                            Record another valuation on a later date to see changes over time.
                        </p>
                    </div>
                )}
            </div>
            {!noValuation && history.length > 1 && (
                <div className={styles.legend} role="group" aria-label="Chart legend">
                    <span>
                        <i style={{ borderColor: lineColor }} />
                        {seriesLabel}
                    </span>
                    <span>
                        <i style={{ borderColor: referenceColor }} />
                        {referenceLabel}
                    </span>
                </div>
            )}
            <MetricRow testId="chart-metrics-row">
                <div className="chart-metric">
                    <span
                        className="chart-metric-label"
                        title="Annual equivalent of full-period Modified Dietz; requires at least one full measured calendar year"
                    >
                        Annualized Return
                    </span>
                    <span
                        className={cx(
                            'chart-metric-value',
                            annualized.value !== null &&
                                (annualized.value >= 0 ? 'positive' : 'negative')
                        )}
                    >
                        {formatPercent(annualized.value)}
                    </span>
                    {annualized.trailing ? (
                        <small className={styles.metricDetail}>Trailing 12M</small>
                    ) : (
                        annualized.reason && (
                            <small className={styles.metricDetail}>{annualized.reason}</small>
                        )
                    )}
                </div>
                <div className="chart-metric">
                    <span
                        className="chart-metric-label"
                        title="Largest observed monthly peak-to-trough decline in linked estimated TWR wealth"
                    >
                        <span className="metric-label-full">Monthly Max Drawdown</span>
                        <span className="metric-label-short">Monthly Max DD</span>
                    </span>
                    <span className="chart-metric-value negative">
                        {risk.maxDrawdown === null ? '—' : risk.maxDrawdown.toFixed(1) + '%'}
                    </span>
                </div>
                <div className="chart-metric">
                    <span
                        className={cx('chart-metric-label', styles.metricLabelWithInfo)}
                        title={volatilityCoverageLabel(risk)}
                    >
                        Monthly Volatility
                        <button
                            type="button"
                            className={styles.metricInfoButton}
                            aria-label="Performance and risk information"
                            aria-expanded={showMetricInformation}
                            aria-controls={metricInformationId}
                            title="Performance and risk information"
                            onClick={() => setShowMetricInformation(show => !show)}
                        >
                            <svg
                                aria-hidden="true"
                                viewBox="0 0 20 20"
                                width="14"
                                height="14"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.6"
                                strokeLinecap="round"
                            >
                                <circle cx="10" cy="10" r="8" />
                                <path d="M10 9v5m0-8h.01" />
                            </svg>
                        </button>
                    </span>
                    <span className="chart-metric-value risk">
                        {risk.volatility === null ? '—' : risk.volatility.toFixed(1) + '%'}
                    </span>
                </div>
            </MetricRow>
            <div
                className={styles.metricInformation}
                id={metricInformationId}
                hidden={!showMetricInformation}
            >
                <p className={styles.metricDetail}>
                    Annualized Return uses the full-period Modified Dietz estimate and requires at
                    least one full year with current opening and closing valuations. When the
                    selected period is unavailable, the trailing 12-month return is used if
                    available.
                </p>
                {annualized.trailing && (
                    <p className={styles.metricDetail}>
                        Annualized Return: {chartDate.format(new Date(annualized.openingDate))} –{' '}
                        {chartDate.format(new Date(annualized.closingDate))}
                    </p>
                )}
                <RiskCoverage risk={risk} showDrawdownExplanation />
                {closingValuationDetails.length > 0 && (
                    <p className={styles.metricDetail}>{closingValuationDetails.join(' · ')}</p>
                )}
            </div>
        </ChartCard>
    );
}
