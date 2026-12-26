import { cx } from '../utils/cx';
import styles from './PortfolioHeatmap.module.css';
import { formatFullMonthYear } from '../utils/dateUtils';
import { formatCellChange, signedValue, heatmapCoverageLabel } from './heatmap/heatmapUtils';
import { formatCurrency } from '../utils';
import DateRangePicker from './DateRangePicker';
import dateStyles from './DateRangePicker.module.css';
import {
    resolveRange,
    normalizeRange,
    calendarBounds,
    historyStart,
    type DateRange,
} from '../utils/dateRange';
import type { TimeRange } from '../types';
import { useReportingDate } from '../hooks/useReportingDate';
import FamilyFilter from './FamilyFilter';
import { useState, useMemo, useCallback, useRef, useLayoutEffect, Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useSettings } from '../contexts/SettingsContext';
import { useIsMobile, useIsTouchDevice } from '../hooks/useMediaQuery';
import { formatMonthLabel, generateMonthRange } from '../utils/dateUtils';
import { generateAssetUrl } from '../utils/navigation';
import { buildAssetHeatmapRow, buildPortfolioHeatmapRow } from './heatmap/buildRows';
import { getColorClass, formatCompactValue, isFirstMonthOfYear } from './heatmap/heatmapUtils';
import HeatmapTooltip from './heatmap/HeatmapTooltip';
import HeatmapStats from './heatmap/HeatmapStats';
import HeatmapMobileCard from './heatmap/HeatmapMobileCard';
import PersonBadge from './PersonBadge';
import type {
    HeatmapCell,
    HeatmapRow,
    TooltipData,
    PortfolioHeatmapProps,
    ViewMode,
    SortDirection,
} from './heatmap/types';

export default function PortfolioHeatmap({
    assets,
    persons,
    owner,
    onOwner,
}: PortfolioHeatmapProps) {
    const { isHidden } = usePrivacy();
    const today = useReportingDate();
    const {
        defaultFilter,
        defaultDateRange,
        currency,
        formatAmount,
        isLoading: settingsLoading,
    } = useSettings();
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const isTouchDevice = useIsTouchDevice();
    const [viewMode, setViewMode] = useState<ViewMode>('percent');
    const [tooltip, setTooltip] = useState<(TooltipData & { touch: boolean }) | null>(null);
    const [sortDirection, setSortDirection] = useState<SortDirection>(null);
    // mobileGridToggled tracks the user's toggle; showMobileGrid derives from it + isMobile
    const [mobileGridToggled, setMobileGridToggled] = useState(false);
    const showMobileGrid = isMobile && mobileGridToggled;
    const gridRef = useRef<HTMLDivElement>(null);

    const [localOwner, setLocalOwner] = useState<string>();
    const selectedPersonId = owner ?? localOwner ?? defaultFilter ?? 'all';
    // Filter assets based on selection
    const filteredAssets = useMemo(() => {
        if (selectedPersonId === 'all') return assets;
        return assets.filter(asset => asset.ownerId === selectedPersonId);
    }, [assets, selectedPersonId]);

    const presetBounds = { from: historyStart(filteredAssets, today), to: today };
    const [override, setOverride] = useState<TimeRange>();
    const [customRange, setCustomRange] = useState<DateRange>();
    const bounds = calendarBounds(assets, today, customRange);
    const preset =
        override ?? (!defaultDateRange || defaultDateRange === 'Custom' ? 'MAX' : defaultDateRange);
    const selection =
        preset === 'Custom' && customRange
            ? normalizeRange(customRange, bounds, 'Month')
            : resolveRange(preset === 'Custom' ? 'MAX' : preset, presetBounds, 'Month');
    const rangeStart = selection.from.slice(0, 7);
    const rangeEnd = selection.to.slice(0, 7);

    // Keep the grid scrolled to its far right so the latest months stay in view
    // (the user can scroll back for older history). Runs on open - desktop mount,
    // or when the mobile "Show full grid" toggle reveals it - and again whenever
    // the visible time range changes (preset or custom range), so the latest
    // month of the new range is shown. Sort/view/person changes don't touch the
    // range, so they leave the user's scroll position alone.
    useLayoutEffect(() => {
        const grid = gridRef.current;
        if (grid) grid.scrollLeft = grid.scrollWidth;
    }, [isMobile, showMobileGrid, settingsLoading, rangeStart, rangeEnd]);

    const visibleMonths = useMemo(
        () => generateMonthRange(rangeStart, rangeEnd),
        [rangeStart, rangeEnd]
    );

    const getPersonName = useCallback(
        (ownerId: string): string => {
            const person = persons.find(p => p.id === ownerId);
            return person?.name || 'Unknown';
        },
        [persons]
    );

    const heatmapData = useMemo(() => {
        const rows = filteredAssets.map(asset =>
            buildAssetHeatmapRow(asset, visibleMonths, getPersonName(asset.ownerId), today)
        );
        if (sortDirection === 'asc')
            return rows.sort(
                (a, b) => (a.totalChangePercent ?? Infinity) - (b.totalChangePercent ?? Infinity)
            );
        if (sortDirection === 'desc')
            return rows.sort(
                (a, b) => (b.totalChangePercent ?? -Infinity) - (a.totalChangePercent ?? -Infinity)
            );
        return rows.sort((a, b) => a.name.localeCompare(b.name));
    }, [filteredAssets, visibleMonths, getPersonName, sortDirection, today]);

    const portfolioRow = useMemo(
        () => buildPortfolioHeatmapRow(filteredAssets, visibleMonths, today),
        [filteredAssets, visibleMonths, today]
    );

    // ── Tooltip helpers ──────────────────────────────────────────────────────

    function inspect(target: HTMLElement, row: HeatmapRow, cell: HeatmapCell, touch = false) {
        const rect = target.getBoundingClientRect();
        setTooltip({
            ...cell,
            touch,
            x: rect.left + rect.width / 2,
            y: rect.top - 10,
            rowId: row.id,
            assetName: row.name,
            category: row.category,
            owner: row.ownerName,
            missing: !cell.hasData,
        });
    }
    function renderCell(row: HeatmapRow, cell: HeatmapCell) {
        const text = formatCellChange(cell, viewMode, isHidden);
        const label =
            (cell.hasData ? text : cell.exists ? 'No Snapshot' : 'Not held') +
            (cell.quality === 'estimated'
                ? ' · Estimated'
                : cell.quality === 'unavailable'
                  ? ' · Unavailable'
                  : '');
        const shade = !cell.exists
            ? 'not-exists'
            : !cell.hasData
              ? styles.missing
              : cell.isInception
                ? 'inception'
                : getColorClass(cell.changePercent);
        return (
            <button
                type="button"
                className={cx('heatmap-cell', styles.cell, shade)}
                disabled={!cell.exists}
                aria-label={row.name + ' · ' + formatFullMonthYear(cell.month) + ' · ' + label}
                data-column={tooltip?.month === cell.month}
                data-current={tooltip?.month === cell.month && tooltip.rowId === row.id}
                onPointerEnter={e => {
                    if (e.pointerType === 'mouse') inspect(e.currentTarget, row, cell);
                }}
                onPointerLeave={e => {
                    if (e.pointerType === 'mouse') setTooltip(null);
                }}
                onFocus={e => {
                    if (!isTouchDevice || e.currentTarget.matches(':focus-visible'))
                        inspect(e.currentTarget, row, cell);
                }}
                onBlur={() => setTooltip(null)}
                onClick={e =>
                    inspect(
                        e.currentTarget,
                        row,
                        cell,
                        'pointerType' in e.nativeEvent && e.nativeEvent.pointerType === 'touch'
                    )
                }
                key={cell.month}
                onKeyDown={e => {
                    if (e.key === 'Escape') setTooltip(null);
                }}
            >
                {showCardList && <span>{formatMonthLabel(cell.month)}</span>}
                {cell.exists && (
                    <span className="cell-change">
                        {text}
                        {cell.quality === 'estimated' ? '*' : ''}
                    </span>
                )}
                {cell.hasData && !cell.isInception && (
                    <span className="cell-value">{formatCompactValue(cell.value, isHidden)}</span>
                )}
            </button>
        );
    }
    function total(row: HeatmapRow) {
        if (viewMode === 'percent')
            return row.totalChangePercent === null
                ? '—'
                : signedValue(row.totalChangePercent, 1) + '%';
        if (row.totalChange === null) return '—';
        if (isHidden) return '••••';
        return (
            (row.totalChange > 0 ? '+' : '') +
            (Number.isInteger(row.totalChange)
                ? formatAmount(row.totalChange)
                : formatCurrency(row.totalChange, currency, 2))
        );
    }

    const toggleSort = () => {
        if (sortDirection === null) setSortDirection('desc');
        else if (sortDirection === 'desc') setSortDirection('asc');
        else setSortDirection(null);
    };

    // ── Shared tooltip props ─────────────────────────────────────────────────

    const tooltipProps = {
        isHidden,
        currency,
        formatAmount,
    };

    // ── Render ───────────────────────────────────────────────────────────────

    const showCardList = isMobile && !showMobileGrid;

    return (
        <>
            <div className={dateStyles.filterRow}>
                <FamilyFilter
                    persons={persons}
                    selected={selectedPersonId}
                    onSelect={onOwner ?? setLocalOwner}
                />
                <DateRangePicker
                    selection={{ ...selection, preset }}
                    bounds={bounds}
                    previewPreset={value => resolveRange(value, presetBounds, 'Month')}
                    unit="Month"
                    onSelect={value => {
                        setOverride(value);
                        setTooltip(null);
                    }}
                    onApply={value => {
                        setCustomRange(value);
                        setOverride('Custom');
                        setTooltip(null);
                    }}
                />
            </div>
            <div
                className={cx('chart-card', 'heatmap-card', styles.panel)}
                data-testid="heatmap-grid"
            >
                <div className="chart-header">
                    <div className="chart-header-left">
                        <h3 className="chart-title">Portfolio Heatmap</h3>
                    </div>
                    <div className="chart-header-right">
                        <div className={cx('time-range-tabs', styles.rangeTabs)}>
                            <button
                                className={cx('time-tab', viewMode === 'percent' && 'active')}
                                aria-pressed={viewMode === 'percent'}
                                onClick={() => setViewMode('percent')}
                            >
                                % Change
                            </button>
                            <button
                                className={cx('time-tab', viewMode === 'value' && 'active')}
                                aria-pressed={viewMode === 'value'}
                                onClick={() => setViewMode('value')}
                            >
                                Value
                            </button>
                        </div>
                    </div>
                </div>

                {/* Heatmap Grid / Mobile Card List */}
                {!heatmapData.length ? (
                    <p>No assets to display.</p>
                ) : !visibleMonths.length ? (
                    <p>No Snapshots in this range.</p>
                ) : showCardList ? (
                    <div className="heatmap-mobile-list">
                        {[portfolioRow, ...heatmapData].map(row => (
                            <HeatmapMobileCard
                                key={row.id}
                                row={row}
                                total={total(row) + (row.quality === 'estimated' ? '*' : '')}
                                renderCell={renderCell}
                            />
                        ))}
                    </div>
                ) : (
                    <div className={cx('heatmap-grid-wrapper', styles.gridWrapper)} ref={gridRef}>
                        <div className={cx('heatmap-main-grid', styles.grid)}>
                            {/* Month Headers */}
                            <div className={cx('heatmap-month-header', styles.monthHeader)}>
                                <div
                                    className={cx('heatmap-asset-name-header', styles.assetHeading)}
                                >
                                    Asset
                                </div>
                                {visibleMonths.map((month, index) => (
                                    <Fragment key={month}>
                                        {isFirstMonthOfYear(month, index) && (
                                            <div
                                                className={cx(
                                                    'year-separator',
                                                    styles.yearSeparator
                                                )}
                                            />
                                        )}
                                        <div
                                            className={cx('heatmap-month', styles.month)}
                                            data-column={tooltip?.month === month}
                                        >
                                            {isFirstMonthOfYear(month, index) && (
                                                <span
                                                    className={cx('year-label', styles.yearLabel)}
                                                >
                                                    {month.substring(0, 4)}
                                                </span>
                                            )}
                                            {formatMonthLabel(month)}
                                        </div>
                                    </Fragment>
                                ))}
                                <button
                                    type="button"
                                    className={cx(
                                        'heatmap-total-header sortable',
                                        styles.totalHeading
                                    )}
                                    onClick={toggleSort}
                                    title="Click to sort by performance"
                                >
                                    Total
                                    {sortDirection && (
                                        <span className="sort-indicator">
                                            {sortDirection === 'desc' ? ' ↓' : ' ↑'}
                                        </span>
                                    )}
                                </button>
                            </div>
                            {[portfolioRow, ...heatmapData].map(row => {
                                const portfolio = row === portfolioRow;
                                return (
                                    <div
                                        key={row.id}
                                        className={cx(
                                            'heatmap-row',
                                            styles.row,
                                            portfolio && 'portfolio-total'
                                        )}
                                        data-row={tooltip?.rowId === row.id}
                                    >
                                        {portfolio ? (
                                            <div
                                                className={cx(
                                                    'heatmap-asset-name',
                                                    styles.assetName
                                                )}
                                            >
                                                <span
                                                    className={cx(
                                                        'asset-name-text',
                                                        styles.nameText
                                                    )}
                                                >
                                                    {row.name}
                                                </span>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                className={cx(
                                                    'heatmap-asset-name clickable',
                                                    styles.assetName
                                                )}
                                                onClick={() =>
                                                    navigate(
                                                        generateAssetUrl(row.ownerName, row.name)
                                                    )
                                                }
                                                title={'View ' + row.name + ' details'}
                                            >
                                                <span className="asset-name-details">
                                                    <span
                                                        className={cx(
                                                            'asset-name-text',
                                                            styles.nameText
                                                        )}
                                                    >
                                                        {row.name}
                                                    </span>
                                                    <PersonBadge
                                                        name={row.ownerName}
                                                        className="asset-owner-badge"
                                                    />
                                                </span>
                                            </button>
                                        )}
                                        {row.cells.map((cell, index) => (
                                            <Fragment key={cell.month}>
                                                {isFirstMonthOfYear(cell.month, index) && (
                                                    <div
                                                        className={cx(
                                                            'year-separator',
                                                            styles.yearSeparator
                                                        )}
                                                    />
                                                )}
                                                {renderCell(row, cell)}
                                            </Fragment>
                                        ))}
                                        <div
                                            className={cx(
                                                'heatmap-cell-total',
                                                styles.cellTotal,
                                                (row.totalChangePercent ?? 0) >= 0
                                                    ? 'positive'
                                                    : 'negative'
                                            )}
                                            title={heatmapCoverageLabel(row)}
                                        >
                                            {total(row)}
                                            {row.quality === 'estimated' ? '*' : ''}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Mobile grid toggle */}
                {isMobile && heatmapData.length > 0 && visibleMonths.length > 0 && (
                    <div className="heatmap-mobile-toggle">
                        <button
                            className="btn-secondary heatmap-mobile-toggle-btn"
                            onClick={() => setMobileGridToggled(v => !v)}
                        >
                            {showMobileGrid ? 'Card view' : 'Show full grid'}
                        </button>
                    </div>
                )}

                <div className={styles.scale} aria-label="Sub-period Return scale">
                    {[
                        ['loss-high', '< −5%'],
                        ['loss-medium', '−5 to < −2%'],
                        ['loss-low', '−2 to < −0.5%'],
                        ['neutral', '−0.5 to < +0.5%'],
                        ['gain-low', '+0.5 to < +2%'],
                        ['gain-medium', '+2 to < +5%'],
                        ['gain-high', '≥ +5%'],
                    ].map(([color, label]) => (
                        <span key={color}>
                            <i className={cx('legend-cell', color)} />
                            {label}
                        </span>
                    ))}
                    <span>— Unavailable · * Estimated</span>
                    {rangeEnd === today.slice(0, 7) && <span>Current month through {today}</span>}
                </div>
                {heatmapData.length > 0 && visibleMonths.length > 0 && (
                    <HeatmapStats portfolioRow={portfolioRow} />
                )}
            </div>

            {/* Tooltip (floating on desktop, drawer on touch/mobile) */}
            {tooltip && (
                <HeatmapTooltip
                    tooltip={tooltip}
                    drawerMode={isMobile || tooltip.touch}
                    onClose={() => setTooltip(null)}
                    {...tooltipProps}
                />
            )}
        </>
    );
}
