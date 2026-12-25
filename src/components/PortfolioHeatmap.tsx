import { cx } from '../utils/cx';
import styles from './PortfolioHeatmap.module.css';
import { formatFullMonthYear } from '../utils/dateUtils';
import { formatCellChange, signedValue } from './heatmap/heatmapUtils';
import { formatCurrency } from '../utils';
import FamilyFilter from './FamilyFilter';
import { useState, useMemo, useCallback, useRef, useLayoutEffect, Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useSettings } from '../contexts/SettingsContext';
import { useIsMobile, useIsTouchDevice } from '../hooks/useMediaQuery';
import { formatMonthLabel, generateMonthRange } from '../utils/dateUtils';
import { generateAssetUrl } from '../utils/navigation';
import { buildAssetHeatmapRow, buildPortfolioHeatmapRow } from './heatmap/buildRows';
import {
    getColorClass,
    formatCompactValue,
    isFirstMonthOfYear,
    getQuickFilterRange,
} from './heatmap/heatmapUtils';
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
    QuickFilter,
} from './heatmap/types';

export default function PortfolioHeatmap({
    assets,
    persons,
    owner,
    onOwner,
}: PortfolioHeatmapProps) {
    const { isHidden } = usePrivacy();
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
    const [custom, setCustom] = useState(false);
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

    // Find the overall date range from all assets
    const { minMonth, maxMonth } = useMemo(() => {
        let min = '9999-12';
        let max = '0000-01';

        assets.forEach(asset => {
            asset.valueHistory.forEach(entry => {
                const month = entry.date.substring(0, 7);
                if (month < min) min = month;
                if (month > max) max = month;
            });
        });

        if (min === '9999-12') {
            const now = new Date();
            min = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            max = min;
        }

        return { minMonth: min, maxMonth: max };
    }, [assets]);

    // Resolved default range from the app-wide default date range setting -
    // null means "no quick-filter default", i.e. full history. Updates
    // reactively when settings load/change, mirroring how settingsPersonId
    // resolves the default person filter above. MAX / Custom / undefined all
    // fall through to full history (live min/max).
    const settingsRange = useMemo(() => {
        if (settingsLoading) return null;
        if (defaultDateRange === 'YTD' || defaultDateRange === '1Y' || defaultDateRange === '5Y') {
            return getQuickFilterRange(defaultDateRange, minMonth, maxMonth);
        }
        return null;
    }, [settingsLoading, defaultDateRange, minMonth, maxMonth]);

    // undefined override = follow the settings default; null = user-selected MAX
    // (follow live min/max); string = user/quick-filter selection.
    const [rangeStartOverride, setRangeStartOverride] = useState<string | null | undefined>(
        undefined
    );
    const [rangeEndOverride, setRangeEndOverride] = useState<string | null | undefined>(undefined);
    const rangeStart =
        (rangeStartOverride !== undefined ? rangeStartOverride : (settingsRange?.start ?? null)) ??
        minMonth;
    const rangeEnd =
        (rangeEndOverride !== undefined ? rangeEndOverride : (settingsRange?.end ?? null)) ??
        maxMonth;

    // Keep the grid scrolled to its far right so the latest months stay in view
    // (the user can scroll back for older history). Runs on open - desktop mount,
    // or when the mobile "Show full grid" toggle reveals it - and again whenever
    // the visible time range changes (quick filter or slider), so the latest
    // month of the new range is shown. Sort/view/person changes don't touch the
    // range, so they leave the user's scroll position alone.
    useLayoutEffect(() => {
        const grid = gridRef.current;
        if (grid) grid.scrollLeft = grid.scrollWidth;
    }, [isMobile, showMobileGrid, settingsLoading, rangeStart, rangeEnd]);

    const allMonths = useMemo(() => generateMonthRange(minMonth, maxMonth), [minMonth, maxMonth]);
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
            buildAssetHeatmapRow(asset, visibleMonths, maxMonth, getPersonName(asset.ownerId))
        );
        if (sortDirection === 'asc')
            return rows.sort((a, b) => a.totalChangePercent - b.totalChangePercent);
        if (sortDirection === 'desc')
            return rows.sort((a, b) => b.totalChangePercent - a.totalChangePercent);
        return rows.sort((a, b) => a.name.localeCompare(b.name));
    }, [filteredAssets, visibleMonths, maxMonth, getPersonName, sortDirection]);

    const portfolioRow = useMemo(
        () => buildPortfolioHeatmapRow(heatmapData, visibleMonths),
        [heatmapData, visibleMonths]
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
        const label = cell.hasData ? text : cell.exists ? 'No Snapshot' : 'Not held';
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
                {cell.exists && <span className="cell-change">{text}</span>}
                {cell.hasData && !cell.isInception && (
                    <span className="cell-value">{formatCompactValue(cell.value, isHidden)}</span>
                )}
            </button>
        );
    }
    function total(row: HeatmapRow) {
        if (!row.cells.some(c => c.hasData)) return '—';
        if (viewMode === 'percent') return signedValue(row.totalChangePercent, 1) + '%';
        if (isHidden) return '••••';
        return (
            (row.totalChange > 0 ? '+' : '') +
            (Number.isInteger(row.totalChange)
                ? formatAmount(row.totalChange)
                : formatCurrency(row.totalChange, currency, 2))
        );
    }

    // ── Quick filter helpers ─────────────────────────────────────────────────

    const applyQuickFilter = (filter: QuickFilter) => {
        setCustom(false);
        setTooltip(null);
        if (filter === 'MAX') {
            // null = follow live min/max automatically
            setRangeStartOverride(null);
            setRangeEndOverride(null);
        } else {
            const { start, end } = getQuickFilterRange(filter, minMonth, maxMonth);
            setRangeStartOverride(start);
            setRangeEndOverride(end);
        }
    };

    const activeQuickFilter = useMemo((): QuickFilter | null => {
        const ytd = getQuickFilterRange('YTD', minMonth, maxMonth);
        const oneY = getQuickFilterRange('1Y', minMonth, maxMonth);
        const fiveY = getQuickFilterRange('5Y', minMonth, maxMonth);
        const max = getQuickFilterRange('MAX', minMonth, maxMonth);

        if (rangeStart === max.start && rangeEnd === max.end) return 'MAX';
        if (rangeStart === ytd.start && rangeEnd === ytd.end) return 'YTD';
        if (rangeStart === oneY.start && rangeEnd === oneY.end) return '1Y';
        if (rangeStart === fiveY.start && rangeEnd === fiveY.end) return '5Y';
        return null;
    }, [rangeStart, rangeEnd, minMonth, maxMonth]);

    const toggleSort = () => {
        if (sortDirection === null) setSortDirection('desc');
        else if (sortDirection === 'desc') setSortDirection('asc');
        else setSortDirection(null);
    };

    // Slider indices
    const startIndex = allMonths.indexOf(rangeStart);
    const endIndex = allMonths.indexOf(rangeEnd);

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
            <FamilyFilter
                persons={persons}
                selected={selectedPersonId}
                onSelect={onOwner ?? setLocalOwner}
            />
            <div
                className={cx('chart-card', 'heatmap-card', styles.panel)}
                data-testid="heatmap-grid"
            >
                <div className="chart-header">
                    <div className="chart-header-left">
                        <h3 className="chart-title">Portfolio Heatmap</h3>
                        <div className="heatmap-period-label">
                            {formatMonthLabel(rangeStart)} → {formatMonthLabel(rangeEnd)}
                        </div>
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

                {/* Time Range Slider */}
                <div className="heatmap-slider-section">
                    <div className={cx('slider-header', styles.sliderHeader)}>
                        <label className="slider-label">Time Range</label>
                        <div className={cx('time-range-tabs', styles.rangeTabs)}>
                            {(['YTD', '1Y', '5Y', 'MAX'] as const).map(filter => (
                                <button
                                    key={filter}
                                    aria-pressed={!custom && activeQuickFilter === filter}
                                    className={cx(
                                        'time-tab',
                                        !custom && activeQuickFilter === filter && 'active'
                                    )}
                                    onClick={() => applyQuickFilter(filter)}
                                >
                                    {filter}
                                </button>
                            ))}
                            <button
                                className={cx('time-tab', custom && 'active')}
                                aria-pressed={custom}
                                onClick={() => {
                                    if (startIndex < 0) setRangeStartOverride(minMonth);
                                    setCustom(true);
                                }}
                            >
                                Custom
                            </button>
                        </div>
                    </div>
                    {custom && (
                        <div className={cx('range-slider-container', styles.rangeSlider)}>
                            <input
                                type="range"
                                min={0}
                                max={allMonths.length - 1}
                                aria-label="First month"
                                aria-valuetext={formatFullMonthYear(rangeStart)}
                                value={startIndex}
                                onChange={e => {
                                    const newStart = allMonths[parseInt(e.target.value)];
                                    if (newStart <= rangeEnd) setRangeStartOverride(newStart);
                                }}
                                className="range-slider range-slider-start"
                            />
                            <input
                                type="range"
                                min={0}
                                max={allMonths.length - 1}
                                aria-label="Last month"
                                aria-valuetext={formatFullMonthYear(rangeEnd)}
                                value={endIndex}
                                onChange={e => {
                                    const newEnd = allMonths[parseInt(e.target.value)];
                                    if (newEnd >= rangeStart) setRangeEndOverride(newEnd);
                                }}
                                className="range-slider range-slider-end"
                            />
                            <div
                                className="range-slider-track"
                                style={{
                                    left: `${(startIndex / Math.max(1, allMonths.length - 1)) * 100}%`,
                                    width: `${((endIndex - startIndex) / Math.max(1, allMonths.length - 1)) * 100}%`,
                                }}
                            />
                        </div>
                    )}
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
                                total={total(row)}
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
                                                row.totalChangePercent >= 0
                                                    ? 'positive'
                                                    : 'negative'
                                            )}
                                        >
                                            {total(row)}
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
                    <span>— No Snapshot</span>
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
