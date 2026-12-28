export type AssetCategory = string;

// Person management
export interface Person {
    id: string;
    name: string;
    displayOrder?: number;
}

export interface ValueEntry {
    id?: number;
    date: string;
    value: number;
    investmentChange?: number; // Can be positive (adding money) or negative (withdrawing)
    notes?: string;
    /** Missing classification denotes a legacy Snapshot, not known funding. */
    flowKind?: 'opening' | 'external' | 'transfer' | null;
    /** Cumulative historical capital at an opening valuation; null means unknown. */
    openingCapital?: number | null;
    transferId?: string | null;
    transferComplete?: boolean;
}

export interface SnapshotInput {
    date: string;
    value: number;
    investmentChange: number;
    notes: string;
    flowKind?: ValueEntry['flowKind'];
    openingCapital?: number | null;
    transferId?: string | null;
    requestId?: string;
}

export interface TransferInput {
    sourceAssetId: string;
    destinationAssetId: string;
    sourceDate: string;
    destinationDate: string;
    sourceValue: number;
    destinationValue: number;
    amount: number;
    notes: string;
}

export type ValuationFrequency = 'monthly' | 'quarterly' | 'semiannual' | 'annual';

export interface Asset {
    valuationFrequency?: ValuationFrequency;
    id: string;
    name: string;
    category: AssetCategory;
    ownerId: string; // Changed from owner to ownerId
    purchaseDate: string;
    purchaseAmount: number;
    currentValue: number;
    valueHistory: ValueEntry[];
}

export type InitialValuationInput = Omit<SnapshotInput, 'flowKind' | 'transferId' | 'requestId'> & {
    flowKind: 'opening' | 'external';
};

export type CreateAssetInput = Omit<Asset, 'id' | 'valueHistory'> & {
    id?: string;
    initialValuation?: InitialValuationInput;
};

export interface PortfolioStats {
    totalValue: number;
    totalInvested: number;
    byCategory: Record<string, number>;
    byOwner: Record<string, number>; // Changed to use person IDs
}

// Default person IDs for migration
export const DEFAULT_PERSON_IDS = {
    self: 'person-self',
    wife: 'person-wife',
    daughter: 'person-daughter',
} as const;

export type TimeRange = 'YTD' | '6M' | '1Y' | '2Y' | '5Y' | 'MAX' | 'Custom';

export const CATEGORY_LABELS: Record<string, string> = {
    etf: 'ETFs',
    crypto: 'Crypto',
    real_estate: 'Real Estate',
    stocks: 'Stocks',
    cash: 'Cash',
    bonds: 'Bonds',
    metal: 'Metals',
};

export const CATEGORY_COLORS: Record<string, string> = {
    etf: '#00D9A5',
    crypto: '#F59E0B',
    real_estate: '#8B5CF6',
    stocks: '#3B82F6',
    cash: '#10B981',
    bonds: '#6366f1',
    metal: '#94a3b8',
};
