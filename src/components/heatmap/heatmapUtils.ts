/**
 * Utility functions for the Portfolio Heatmap
 * Extracted from PortfolioHeatmap.tsx for reusability and testability
 */

/**
 * Get CSS color class based on percentage change
 */
export const getColorClass = (changePercent: number): string => {
    if (changePercent >= 5) return 'gain-high';
    if (changePercent >= 2) return 'gain-medium';
    if (changePercent >= 0.5) return 'gain-low';
    if (changePercent >= -0.5) return 'neutral';
    if (changePercent >= -2) return 'loss-low';
    if (changePercent >= -5) return 'loss-medium';
    return 'loss-high';
};

/**
 * Format a value in compact notation (e.g., "15.2k" or "1.5M")
 */
export const formatCompactValue = (value: number, isHidden: boolean): string => {
    if (isHidden) return '***';
    if (Math.abs(value) >= 1_000_000) {
        return `${(value / 1_000_000).toFixed(1)}M`;
    }
    if (Math.abs(value) >= 1_000) {
        return `${(value / 1_000).toFixed(1)}k`;
    }
    return value.toFixed(0);
};

/**
 * Check if a month is the first month of its year (for year separator rendering)
 */
export const isFirstMonthOfYear = (month: string, index: number): boolean => {
    if (index === 0) return false; // Don't show separator before first column
    return month.endsWith('-01');
};

/**
 * Get quick filter date range
 */
export const getQuickFilterRange = (
    filter: 'YTD' | '1Y' | '5Y' | 'MAX',
    minMonth: string,
    maxMonth: string
): { start: string; end: string } => {
    const now = new Date();
    const currentYear = now.getFullYear();

    switch (filter) {
        case 'YTD':
            return {
                start: `${currentYear}-01`,
                end: maxMonth,
            };
        case '1Y': {
            const oneYearAgo = new Date(now);
            oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
            const startMonth = `${oneYearAgo.getFullYear()}-${String(oneYearAgo.getMonth() + 1).padStart(2, '0')}`;
            return {
                start: startMonth < minMonth ? minMonth : startMonth,
                end: maxMonth,
            };
        }
        case '5Y': {
            const fiveYearsAgo = new Date(now);
            fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
            const startMonth = `${fiveYearsAgo.getFullYear()}-${String(fiveYearsAgo.getMonth() + 1).padStart(2, '0')}`;
            return {
                start: startMonth < minMonth ? minMonth : startMonth,
                end: maxMonth,
            };
        }
        case 'MAX':
        default:
            return { start: minMonth, end: maxMonth };
    }
};

/**
 * Calculate volatility (standard deviation of monthly returns)
 */
export const calculateVolatility = (monthlyReturns: number[]): number => {
    if (monthlyReturns.length === 0) return 0;
    const mean = monthlyReturns.reduce((sum, val) => sum + val, 0) / monthlyReturns.length;
    const variance =
        monthlyReturns.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) /
        monthlyReturns.length;
    return Math.sqrt(variance);
};

const MONTH_ABBRS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/**
 * Convert a "YYYY-MM" month string to a 3-letter abbreviation (e.g. "Jan")
 */
export const formatMonthAbbr = (month: string): string => {
    const m = parseInt(month.substring(5, 7), 10) - 1;
    return MONTH_ABBRS[m] ?? month;
};
/** Preserve direction when a non-zero measurement rounds below the display precision. */
export function signedValue(value: number, digits: number) {
    const sign = value < 0 ? '-' : value > 0 ? '+' : '';
    const magnitude = Math.abs(value);
    if (digits === 1 && magnitude > 0 && magnitude < 0.1) digits = 2;
    const minimum = 10 ** -digits;
    return (
        sign +
        (magnitude > 0 && Number(magnitude.toFixed(digits)) === 0
            ? '<' + minimum.toFixed(digits)
            : magnitude.toFixed(digits))
    );
}

export function formatCellChange(
    cell: import('./types').HeatmapCell,
    mode: import('./types').ViewMode,
    hidden: boolean
) {
    if (!cell.hasData) return '—';
    if (cell.isInception) return 'START';
    if (mode === 'percent') return signedValue(cell.changePercent, 1) + '%';
    if (hidden) return '••••';
    if (Math.abs(cell.change) >= 1000) return signedValue(cell.change / 1000, 2) + 'k';
    return signedValue(cell.change, Number.isInteger(cell.change) ? 0 : 2);
}
