import { useMemo } from 'react';
import type { Asset, TimeRange } from '../types';
import { computeAssetGain, type AssetGain } from '../utils/assetGain';
import { portfolioRange } from '../utils/dateRange';
import { useReportingDate } from './useReportingDate';
import {
    annualizedReturnDetails,
    calculatePerformance,
    type PerformanceStats,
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
    annualized: ReturnType<typeof annualizedReturnDetails> & {
        trailing: boolean;
        openingDate: string;
        closingDate: string;
    };
}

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
        const selectedAnnualized = sameDayPeriod
            ? { value: null, reason: '1 year required' }
            : annualizedReturnDetails(calendar);
        let annualized = {
            ...selectedAnnualized,
            trailing: false,
            openingDate: portfolio.openingDate,
            closingDate: portfolio.closingDate,
        };
        if (!sameDayPeriod && selectedAnnualized.value === null) {
            const trailingRange = portfolioRange(assets, '1Y', undefined, undefined, range.to);
            if (trailingRange.from !== range.from) {
                const trailing = calculatePerformance(
                    assets,
                    new Date(trailingRange.from),
                    new Date(trailingRange.to)
                );
                const trailingAnnualized = annualizedReturnDetails(trailing);
                if (trailingAnnualized.value !== null) {
                    annualized = {
                        ...trailingAnnualized,
                        trailing: true,
                        openingDate: trailing.openingDate,
                        closingDate: trailing.closingDate,
                    };
                }
            }
        }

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
