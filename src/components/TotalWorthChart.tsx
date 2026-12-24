import { cx } from '../utils/cx';
import styles from './TotalWorthChart.module.css';
import CustomDateRange from './CustomDateRange';
import { getDateRangeFromTimeRange } from '../utils/dateUtils';
import { tooltipColor } from './chartTooltip';
import { ChartCard, MetricRow, SegmentedControl, ViewTabs } from './ChartControls';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useSettings } from '../contexts/SettingsContext';
import type { TimeRange } from '../types';

interface TotalWorthChartProps {
    timeRange: TimeRange;
    setTimeRange: (range: TimeRange) => void;
    customStartDate: string;
    setCustomStartDate: (date: string) => void;
    customEndDate: string;
    setCustomEndDate: (date: string) => void;
}

import { useRef, useEffect } from 'react';
import { Line } from 'react-chartjs-2';
import type { Chart } from 'chart.js';
import {
    calculateCAGR,
    calculateMaxDrawdown,
    calculateVolatilityFromHistory,
    toPeriodReturnSeries,
} from '../utils/performance';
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

const chartDate = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
});

export default function TotalWorthChart({
    timeRange,
    setTimeRange,
    customStartDate,
    setCustomStartDate,
    customEndDate,
    setCustomEndDate,
}: TotalWorthChartProps) {
    const { theme } = useSettings();
    const { isHidden, formatAmount } = usePrivacy();
    const { portfolio } = usePortfolioPerformanceContext();
    const [view, setView] = useChartView();
    const isPerformance = view === 'performance';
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

    // Header gain/% come from the same snapshot-history computation the chart plots,
    // in every range (incl. MAX), so the Performance line always lands on the header.
    const displayGain = calculatedGain;
    const displayGainPercent = calculatedGainPercent;

    const unavailable = displayGain === null || displayGainPercent === null;
    const cagr =
        unavailable || history.length < 2 ? null : calculateCAGR(history, displayGainPercent);
    const formatPercent = (value: number) => {
        const sign = value >= 0 ? '+' : '';
        return `${sign}${value.toFixed(2)}%`;
    };

    // Performance view: value line = period return rebased to 0% at the range start,
    // invested line = flat 0% baseline. Total Worth view: both lines in absolute
    // currency. Privacy masks figures separately.
    const performanceData = unavailable ? [] : toPeriodReturnSeries(history);
    const baseGain = history.length > 0 ? history[0].value - history[0].invested : 0;
    const valueData = isPerformance ? performanceData : history.map(h => h.value);
    const investedData = isPerformance ? history.map(() => 0) : history.map(h => h.invested);

    // One colour for the whole series, decided by the headline gain/loss: green
    // when up over the selected period, red when down (cyan in high-contrast).
    const isPositiveOverall = unavailable || displayGain >= 0;
    const lineColor = isHighContrast ? '#00FFFF' : isPositiveOverall ? '#00D9A5' : '#FF6B6B';
    const fillRgb = isPositiveOverall ? '0, 217, 165' : '255, 107, 107';
    const referenceColor = isHighContrast ? '#FFFF00' : '#3B82F6';
    const seriesLabel = isPerformance ? 'Period Return' : 'Total Worth';
    const referenceLabel = isPerformance ? '0% baseline' : 'Invested Capital';
    const { startDate, endDate } = getDateRangeFromTimeRange(
        timeRange,
        customStartDate,
        customEndDate
    );
    const firstDate = timeRange === 'MAX' && history.length ? new Date(history[0].date) : startDate;
    const range =
        timeRange === 'MAX' && !history.length
            ? 'All history'
            : chartDate.format(firstDate) + ' – ' + chartDate.format(endDate);
    const formatPoint = isPerformance ? formatPercent : formatAmount;
    const tone = unavailable ? undefined : isPositiveOverall ? styles.gain : styles.loss;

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
                    gradient.addColorStop(0, `rgba(${fillRgb}, 0.3)`);
                    gradient.addColorStop(1, `rgba(${fillRgb}, 0)`);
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
                displayColors: false,
                // In Performance view the Invested line is a flat 0% baseline - hide its
                // tooltip row so it doesn't show a redundant "Invested: 0%" every time.
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                filter: (item: any) => !(isPerformance && item.datasetIndex === 1),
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
                            return referenceLabel + ': ' + formatAmount(item.invested);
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
                        const item = history[index];
                        if (!item || unavailable) return '';

                        // Performance view is period-relative: gain since the range start.
                        // Gate the amount on the same basis as toPeriodReturnSeries so the
                        // amount and % never disagree at a non-positive period-start basis.
                        const periodBasis =
                            history.length > 0
                                ? history[0].value + (item.invested - history[0].invested)
                                : 0;
                        const gainLoss = isPerformance
                            ? periodBasis > 0
                                ? item.value - item.invested - baseGain
                                : 0
                            : item.value - item.invested;
                        const gainLossPercent = isPerformance
                            ? performanceData[index]
                            : item.invested > 0
                              ? (gainLoss / item.invested) * 100
                              : 0;
                        const sign = gainLoss >= 0 ? '+' : '';

                        if (isHidden) {
                            return `Gain/Loss: ${sign}${gainLossPercent.toFixed(2)}%`;
                        }

                        return `Gain/Loss: ${sign}${formatAmount(gainLoss)} (${sign}${gainLossPercent.toFixed(2)}%)`;
                    },
                },
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                footerColor: (context: any) => {
                    if (!context.tooltipItems || !context.tooltipItems.length) return '#fff';
                    const index = context.tooltipItems[0].dataIndex;
                    const item = history[index];
                    if (!item) return '#fff';

                    const isPositive = isPerformance
                        ? item.value - item.invested - baseGain >= 0
                        : item.value >= item.invested;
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
                        if (isPerformance) {
                            const sign = num >= 0 ? '+' : '';
                            return `${sign}${num.toFixed(0)}%`;
                        }
                        // Total Worth view shows currency; privacy masks the scale.
                        if (isHidden) return '•••';
                        if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
                        if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
                        return num;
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
                <div className="chart-header-right">
                    <SegmentedControl
                        label="Time range"
                        options={['YTD', '1Y', '5Y', 'MAX', 'Custom'] as TimeRange[]}
                        selected={timeRange}
                        onSelect={range => {
                            if (range === 'Custom' && !customStartDate) {
                                const { startDate, endDate } = getDateRangeFromTimeRange(timeRange);
                                const start =
                                    timeRange === 'MAX'
                                        ? (history[0]?.date ?? endDate.toISOString().slice(0, 10))
                                        : startDate.toISOString().slice(0, 10);
                                setCustomStartDate(start);
                                setCustomEndDate(endDate.toISOString().slice(0, 10));
                            }
                            setTimeRange(range);
                        }}
                        testId="time-range-tabs"
                        optionId={v => 'time-range-' + v}
                    />
                    {timeRange === 'Custom' && (
                        <CustomDateRange
                            start={customStartDate}
                            end={customEndDate}
                            onChange={(from, to) => {
                                setCustomStartDate(from);
                                setCustomEndDate(to);
                            }}
                        />
                    )}
                </div>
            </div>
            <div className={styles.range}>{range}</div>
            <dl className={styles.results}>
                <div>
                    <dt>Total Worth</dt>
                    <dd data-testid="total-worth-value">{formatAmount(currentValue)}</dd>
                </div>
                <div>
                    <dt>Gain/Loss</dt>
                    <dd className={tone}>
                        {unavailable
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
                {isPerformance && unavailable ? (
                    <div className="empty-state">
                        Add an opening valuation to calculate performance.
                    </div>
                ) : history.length > 1 ? (
                    <Line
                        ref={chartRef}
                        data={data}
                        options={options}
                        role="img"
                        aria-label={`${seriesLabel}, ${range}, from ${formatPoint(valueData[0])} to ${formatPoint(valueData[valueData.length - 1])}`}
                    />
                ) : (
                    <div className="empty-state">
                        <p className="empty-text">
                            Add more investments or updates to see performance over time
                        </p>
                    </div>
                )}
            </div>
            {history.length > 1 && !(isPerformance && unavailable) && (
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
                        title="Compound Annual Growth Rate - annualised return"
                    >
                        CAGR
                    </span>
                    <span
                        className={cx(
                            'chart-metric-value',
                            cagr !== null && (cagr >= 0 ? 'positive' : 'negative')
                        )}
                    >
                        {cagr === null ? '—' : formatPercent(cagr)}
                    </span>
                </div>
                <div className="chart-metric">
                    <span
                        className="chart-metric-label"
                        title="Largest peak-to-trough decline in portfolio value"
                    >
                        <span className="metric-label-full">Max Drawdown</span>
                        <span className="metric-label-short">Max DD</span>
                    </span>
                    <span className="chart-metric-value negative">
                        {(() => {
                            const dd = unavailable ? null : calculateMaxDrawdown(history);
                            return dd === null ? '-' : `${dd.toFixed(1)}%`;
                        })()}
                    </span>
                </div>
                <div className="chart-metric">
                    <span
                        className="chart-metric-label"
                        title="Standard deviation of returns - a measure of risk"
                    >
                        Volatility
                    </span>
                    <span className="chart-metric-value risk">
                        {unavailable || history.length < 2
                            ? '-'
                            : `${calculateVolatilityFromHistory(history).toFixed(1)}%`}
                    </span>
                </div>
            </MetricRow>
        </ChartCard>
    );
}
