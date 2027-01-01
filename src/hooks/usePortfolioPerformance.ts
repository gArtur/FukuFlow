import { useMemo } from 'react';
import type { Asset, TimeRange } from '../types';
import { computeAssetGain, type AssetGain } from '../utils/assetGain';
import { portfolioRange } from '../utils/dateRange';
import { previousDay } from '../utils/dateUtils';
import { useReportingDate } from './useReportingDate';
import {
    annualizedReturnDetails,
    calculatePerformance,
    type PerformanceStats,
    type AnnualizedReturnDetails,
    type AnnualizedValuationIssue,
} from '../utils/performance';
import { calculateMonthlyRisk, type MonthlyRisk } from '../utils/performanceRisk';
import { withSameDayPeriodEstimate } from '../utils/selectedPerformance';

/** The active range (and follow-general flag) that performance is computed over. */
export interface PerformanceWindow {
    /** When true and a bounded range is active, per-asset gains rebase to that window. */
    assetsFollowGeneral?: boolean;
    timeRange?: TimeRange;
    customStartDate?: string;
    customEndDate?: string;
}

export interface PortfolioPerformance {
    /** Null when per-asset results cover all history, independently of the chart. */
    assetWindow: { timeRange: TimeRange; startDate: Date; endDate: Date } | null;
    /** Per-asset gain over the active window - identical to computeAssetGain(asset, window). */
    getAssetGain: (asset: Asset) => AssetGain;
    /** Portfolio performance series over the active window, as the Total Worth chart plots it. */
    portfolio: PerformanceStats;
    risk: MonthlyRisk;
    annualized: AnnualizedPeriod & { attempts: AnnualizedPeriod[] };
}

type AnnualizedPeriod = Omit<AnnualizedReturnDetails, 'issues'> & {
    kind: 'selected' | 'trailing' | 'previous-month-trailing';
    openingDate: string;
    closingDate: string;
    issues: (AnnualizedValuationIssue & { assetName: string })[];
};

/**
 * Compute portfolio performance once per (assets, window) and share it.
 *
 * The asset cards, the table, and the Total Worth chart all need the same
 * window-relative numbers; without this they each call calculatePerformance
 * independently (N+1 passes per render). This memoizes a per-asset gain lookup
 * and the portfolio series so a single computation feeds every consumer. The
 * underlying math stays in computeAssetGain / calculatePerformance.
 */
export function usePortfolioPerformance(
    assets: Asset[],
    window: PerformanceWindow
): PortfolioPerformance {
    const { assetsFollowGeneral, timeRange, customStartDate, customEndDate } = window;
    const today = useReportingDate();

    return useMemo(() => {
        const range = portfolioRange(
            assets,
            timeRange ?? 'MAX',
            customStartDate,
            customEndDate,
            today
        );
        const options = {
            assetsFollowGeneral,
            timeRange,
            resolvedRange: range,
            today,
        };

        const gains = new Map<string, AssetGain>();
        for (const asset of assets) {
            gains.set(asset.id, computeAssetGain(asset, options));
        }

        const startDate = new Date(range.from);
        const endDate = new Date(range.to);
        const calendar = calculatePerformance(assets, startDate, endDate);
        const portfolio = withSameDayPeriodEstimate(assets, calendar);
        const sameDayPeriod = portfolio.reasons.includes('same-day-period');
        const names = new Map(assets.map(asset => [asset.id, asset.name]));
        function measureAnnualized(
            performance: PerformanceStats,
            kind: AnnualizedPeriod['kind'],
            sameDay: boolean
        ): AnnualizedPeriod {
            const details = annualizedReturnDetails(performance);
            return {
                ...details,
                ...(sameDay
                    ? { value: null, quality: 'unavailable' as const, reason: '1 year required' }
                    : {}),
                kind,
                openingDate: performance.openingDate,
                closingDate: performance.closingDate,
                issues: details.issues.map(issue => ({
                    ...issue,
                    assetName: names.get(issue.assetId) ?? issue.assetId,
                })),
            };
        }
        const selected = measureAnnualized(calendar, 'selected', sameDayPeriod);
        const attempts = [selected];
        function tryTrailing(end: string, kind: AnnualizedPeriod['kind']) {
            const trailingRange = portfolioRange(assets, '1Y', undefined, undefined, end);
            if (trailingRange.from === range.from && trailingRange.to === range.to) return;
            const trailing = calculatePerformance(
                assets,
                new Date(trailingRange.from),
                new Date(trailingRange.to)
            );
            const sameDay = withSameDayPeriodEstimate(assets, trailing).reasons.includes(
                'same-day-period'
            );
            attempts.push(measureAnnualized(trailing, kind, sameDay));
        }
        if (!sameDayPeriod && selected.value === null) {
            tryTrailing(range.to, 'trailing');
            if (
                attempts.every(attempt => attempt.value === null) &&
                attempts.some(attempt =>
                    attempt.issues.some(
                        issue => issue.boundary === 'closing' && issue.reason === 'overdue'
                    )
                )
            ) {
                tryTrailing(previousDay(range.to.slice(0, 7) + '-01'), 'previous-month-trailing');
            }
        }
        const annualized = {
            ...(attempts.find(attempt => attempt.value !== null) ?? selected),
            attempts,
        };

        return {
            assetWindow:
                assetsFollowGeneral && timeRange ? { timeRange, startDate, endDate } : null,
            getAssetGain: (asset: Asset) => gains.get(asset.id) ?? computeAssetGain(asset, options),
            portfolio,
            annualized,
            risk: calculateMonthlyRisk(assets, calendar),
        };
    }, [assets, assetsFollowGeneral, timeRange, customStartDate, customEndDate, today]);
}
