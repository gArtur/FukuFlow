import type { Asset } from '../../types';
import type { PerformanceQuality, PerformanceReason } from '../../utils/performance';

export interface HeatmapCell {
    month: string;
    value: number;
    previousValue: number;
    change: number | null;
    changePercent: number | null;
    hasData: boolean;
    exists: boolean;
    isInception: boolean;
    monthlyFlow: number | null;
    quality: PerformanceQuality;
    reasons: PerformanceReason[];
    openingValuationDate?: string;
    closingValuationDate?: string;
}

export interface HeatmapRow {
    id: string;
    name: string;
    category: string;
    ownerName: string;
    cells: HeatmapCell[];
    totalChange: number | null;
    totalChangePercent: number | null;
    startValue: number;
    endValue: number;
    quality: PerformanceQuality;
    reasons: PerformanceReason[];
    openingValuationDate?: string;
    closingValuationDate?: string;
}

export interface TooltipData {
    rowId?: string;
    missing?: boolean;
    x: number;
    y: number;
    assetName: string;
    month: string;
    value: number;
    previousValue: number;
    change: number | null;
    changePercent: number | null;
    category: string;
    owner: string;
    quality?: PerformanceQuality;
    reasons?: PerformanceReason[];
    openingValuationDate?: string;
    closingValuationDate?: string;
}

export type PortfolioHeatmapProps = import('../FamilyFilter').OwnerSelection & {
    assets: Asset[];
    persons: import('../../types').Person[];
};

export type ViewMode = 'percent' | 'value';
export type SortDirection = 'asc' | 'desc' | null;
