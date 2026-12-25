import Icon from './Icon';
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Doughnut } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement } from 'chart.js';
import type { Chart } from 'chart.js';
import { SegmentedControl } from './ChartControls';
import styles from './AllocationChart.module.css';
import type { PortfolioStats, AssetCategory, Asset, Person } from '../types';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useSettings } from '../contexts/SettingsContext';

ChartJS.register(ArcElement);

interface AllocationChartProps {
    stats: PortfolioStats;
    assets?: Asset[];
    persons?: Person[];
}

type ViewMode = 'category' | 'investment';

export default function AllocationChart({
    stats,
    assets = [],
    persons = [],
}: AllocationChartProps) {
    const { formatAmount } = usePrivacy();
    const { categories: categoryConfig, theme } = useSettings();
    const [viewMode, setViewMode] = useState<ViewMode>('category');
    const [inspected, setInspected] = useState<{ key: string; pinned: boolean } | null>(null);

    // Auto-generate colors for investments
    const getInvestmentColor = useCallback(
        (index: number) => {
            const isHighContrast = theme === 'high-contrast';
            if (isHighContrast) {
                const highContrastColors = [
                    '#00FFFF', // Cyan
                    '#FF00FF', // Magenta
                    '#FFFF00', // Yellow
                    '#00FF00', // Lime
                    '#FF0000', // Red
                    '#0000FF', // Blue
                    '#FFFFFF', // White
                    '#FFA500', // Orange
                ];
                return highContrastColors[index % highContrastColors.length];
            }

            const colors = [
                '#3B82F6',
                '#10B981',
                '#F59E0B',
                '#EF4444',
                '#8B5CF6',
                '#EC4899',
                '#6366F1',
                '#14B8A6',
                '#F97316',
                '#06B6D4',
                '#84CC16',
                '#D946EF',
                '#EAB308',
                '#64748B',
                '#A855F7',
            ];
            return colors[index % colors.length];
        },
        [theme]
    );

    const chartData = useMemo(() => {
        if (viewMode === 'category') {
            const categoryKeys = Object.keys(stats.byCategory) as AssetCategory[];
            const nonZeroCategories = categoryKeys
                .filter(cat => stats.byCategory[cat] > 0)
                .sort((a, b) => stats.byCategory[b] - stats.byCategory[a]);

            // Helpers to get label and color
            const getCategoryLabel = (key: string) =>
                categoryConfig.find(c => c.key === key)?.label || key;
            const getCategoryColor = (key: string) => {
                if (theme === 'high-contrast') {
                    // Map common categories to high contrast colors
                    switch (key) {
                        case 'stocks':
                            return '#00FFFF'; // Cyan
                        case 'etf':
                            return '#FFFF00'; // Yellow
                        case 'crypto':
                            return '#FF00FF'; // Magenta
                        case 'cash':
                            return '#00FF00'; // Lime
                        case 'realExp':
                            return '#FF0000'; // Red
                        case 'bonds':
                            return '#0000FF'; // Blue
                        default:
                            return '#FFFFFF'; // White
                    }
                }
                return categoryConfig.find(c => c.key === key)?.color || '#999';
            };

            const total = nonZeroCategories.reduce((acc, cat) => acc + stats.byCategory[cat], 0);

            return {
                labels: nonZeroCategories.map(cat => getCategoryLabel(cat)),
                data: nonZeroCategories.map(cat => stats.byCategory[cat]),
                colors: nonZeroCategories.map(cat => getCategoryColor(cat)),
                total,
                items: nonZeroCategories.map(cat => ({
                    key: cat,
                    label: getCategoryLabel(cat),
                    value: stats.byCategory[cat],
                    color: getCategoryColor(cat),
                    percentage: ((stats.byCategory[cat] / total) * 100).toFixed(1),
                })),
            };
        } else {
            // Investment mode
            // Show individual assets, not grouped by name.

            const items = assets
                .filter(asset => asset.currentValue > 0)
                .sort((a, b) => b.currentValue - a.currentValue)
                .map((asset, i) => {
                    const isNameDuplicated =
                        assets.filter(a => a.name === asset.name && a.currentValue > 0).length > 1;
                    let label = asset.name;

                    if (isNameDuplicated) {
                        const owner = persons.find(p => p.id === asset.ownerId);
                        if (owner) {
                            label = `${asset.name} (${owner.name})`;
                        }
                    }

                    return {
                        key: asset.id,
                        label,
                        value: asset.currentValue,
                        color: getInvestmentColor(i),
                        percentage: '', // calculated later
                    };
                });

            const total = items.reduce((acc, item) => acc + item.value, 0);

            // Calculate percentages
            items.forEach(item => {
                item.percentage = ((item.value / total) * 100).toFixed(1);
            });

            return {
                labels: items.map(item => item.label),
                data: items.map(item => item.value),
                colors: items.map(item => item.color),
                total,
                items,
            };
        }
    }, [viewMode, stats, assets, categoryConfig, persons, theme, getInvestmentColor]);

    const chartRef = useRef<Chart<'doughnut'>>(null);

    const activeIndex = chartData.items.findIndex(item => item.key === inspected?.key);
    const active = chartData.items[activeIndex];
    function preview(index: number) {
        const key = chartData.items[index]?.key;
        if (key !== inspected?.key) setInspected(key ? { key, pinned: false } : null);
    }
    function toggle(index: number) {
        const key = chartData.items[index]?.key;
        setInspected(
            !key || (inspected?.pinned && inspected.key === key) ? null : { key, pinned: true }
        );
    }
    function sliceAt(event: MouseEvent) {
        return (
            chartRef.current?.getElementsAtEventForMode(
                event,
                'point',
                { intersect: true },
                false
            )[0]?.index ?? -1
        );
    }
    useEffect(() => {
        const chart = chartRef.current;
        if (!chart) return;
        chart.setActiveElements(activeIndex < 0 ? [] : [{ datasetIndex: 0, index: activeIndex }]);
        chart.update('none');
    }, [activeIndex, chartData]);

    // specific border colors matching card backgrounds
    const borderColor =
        theme === 'light' ? '#FFFFFF' : theme === 'high-contrast' ? '#000000' : '#16161A';

    const data = useMemo(
        () => ({
            labels: chartData.labels,
            datasets: [
                {
                    data: chartData.data,
                    backgroundColor: chartData.colors,
                    borderColor: borderColor,
                    borderWidth: 3,
                    hoverOffset: 8,
                },
            ],
        }),
        [chartData, borderColor]
    );

    // No floating tooltip - the hovered segment's details are shown in the doughnut center.
    const options = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            cutout: '76%',
            // A shared selection drives both canvas and keyboard-accessible legend.
            events: [],
            animation: false as const,
            plugins: {
                legend: { display: false },
                // Tooltip is registered globally by other charts; disable it here so the
                // hovered segment's details show only in the doughnut center.
                tooltip: { enabled: false },
            },
        }),
        []
    );

    if (chartData.items.length === 0) {
        return (
            <div className="chart-card allocation-card">
                <div className="chart-header">
                    <h3 className="chart-title">Current allocation</h3>
                </div>
                <div className="empty-state">
                    <Icon name="chartPie" size={32} className="empty-icon" />
                    <p className="empty-text">Add investments to see allocation</p>
                </div>
            </div>
        );
    }

    return (
        <div className="chart-card allocation-card" data-testid="allocation-chart">
            <div className={styles.header}>
                <h3>Current allocation</h3>
                <SegmentedControl
                    label="Allocation view"
                    options={['Type', 'Investments'] as const}
                    selected={viewMode === 'category' ? 'Type' : 'Investments'}
                    onSelect={option => {
                        setViewMode(option === 'Type' ? 'category' : 'investment');
                        setInspected(null);
                    }}
                />
            </div>
            <div className="doughnut-container">
                <Doughnut
                    ref={chartRef}
                    data={data}
                    options={options}
                    role="img"
                    aria-label="Allocation by share"
                    onPointerMove={event => {
                        if (event.pointerType === 'mouse') preview(sliceAt(event.nativeEvent));
                    }}
                    onPointerLeave={event => {
                        if (event.pointerType === 'mouse') setInspected(null);
                    }}
                    onClick={event => toggle(sliceAt(event.nativeEvent))}
                />
                <div className={styles.center} role="status">
                    <span>{active?.label ?? 'Total Worth'}</span>
                    <strong>{formatAmount(active?.value ?? stats.totalValue)}</strong>
                    {active && <span>{active.percentage}%</span>}
                </div>
            </div>
            <div className={styles.legend}>
                {chartData.items.map((item, index) => (
                    <button
                        key={item.key}
                        type="button"
                        aria-pressed={index === activeIndex}
                        onPointerEnter={event => {
                            if (event.pointerType === 'mouse') preview(index);
                        }}
                        onPointerLeave={event => {
                            if (event.pointerType === 'mouse') setInspected(null);
                        }}
                        onFocus={() => preview(index)}
                        onBlur={() => setInspected(null)}
                        onClick={() => toggle(index)}
                        onKeyDown={event => {
                            if (event.key === 'Escape') setInspected(null);
                        }}
                    >
                        <span className={styles.dot} style={{ backgroundColor: item.color }} />
                        <span>{item.label}</span>
                        <span className={styles.percent}>{item.percentage}%</span>
                        <strong>{formatAmount(item.value)}</strong>
                    </button>
                ))}
            </div>
        </div>
    );
}
