import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import type { Asset, CreateAssetInput } from '../types';
import { ApiClient } from '../lib/apiClient';
import { computePortfolioStats } from '../utils/portfolioStats';

export function usePortfolio() {
    const [assets, setAssets] = useState<Asset[]>([]);
    const [selectedOwner, setSelectedOwner] = useState<string>('all');
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchAssets = useCallback(async () => {
        setIsLoading(true);
        try {
            setError(null);
            const data = await ApiClient.getAssets();
            setAssets(data);
        } catch (error) {
            console.error('Failed to fetch assets:', error);
            setError('Failed to load assets. Please try again.');
            toast.error('Failed to load assets');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        // fetchAssets sets isLoading(true) synchronously for immediate UI feedback before
        // the async API call resolves. This is intentional - not a cascading state update.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchAssets();
    }, [fetchAssets]);

    const filteredAssets =
        selectedOwner === 'all' ? assets : assets.filter(a => a.ownerId === selectedOwner);

    const addAsset = useCallback(async (asset: CreateAssetInput): Promise<Asset | undefined> => {
        try {
            const newAsset = await ApiClient.addAsset(asset);
            setAssets(prev => [...prev.filter(a => a.id !== newAsset.id), newAsset]);
            toast.success('Asset added successfully');
            return newAsset;
        } catch (error) {
            if (asset.id) {
                try {
                    const existing = ((await ApiClient.getAssets()) as Asset[]).find(
                        item => item.id === asset.id
                    );
                    if (existing) {
                        setAssets(prev => [...prev.filter(a => a.id !== asset.id), existing]);
                        return existing;
                    }
                } catch {
                    // The wizard retains the request ID for its next retry.
                }
            }
            console.error('Failed to add asset:', error);
            toast.error('Failed to add asset');
            return undefined;
        }
    }, []);

    const deleteAsset = useCallback(async (id: string) => {
        try {
            await ApiClient.deleteAsset(id);
            setAssets(prev => prev.filter(asset => asset.id !== id));
            toast.success('Asset deleted');
            return true;
        } catch (error) {
            console.error('Failed to delete asset:', error);
            toast.error('Failed to delete asset');
            return false;
        }
    }, []);

    const updateAsset = useCallback(
        async (id: string, updates: Partial<Omit<Asset, 'id' | 'valueHistory'>>) => {
            try {
                await ApiClient.updateAsset(id, updates);
                setAssets(prev =>
                    prev.map(asset => {
                        if (asset.id !== id) return asset;
                        return { ...asset, ...updates };
                    })
                );
                toast.success('Asset updated successfully');
                return true;
            } catch (error) {
                console.error('Failed to update asset:', error);
                toast.error('Failed to update asset');
                return false;
            }
        },
        []
    );

    return {
        allAssets: assets,
        filteredAssets,
        selectedOwner,
        setSelectedOwner,
        stats: computePortfolioStats(filteredAssets),
        totalStats: computePortfolioStats(assets),
        addAsset,
        deleteAsset,
        updateAsset,
        isLoading,
        error,
        refreshAssets: fetchAssets,
    };
}
