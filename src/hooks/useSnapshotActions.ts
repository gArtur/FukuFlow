import { useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { ApiClient } from '../lib/apiClient';
import type { Asset, SnapshotInput, TransferInput } from '../types';

interface UseSnapshotActionsProps {
    assets: readonly Asset[];
    refreshAssets: () => Promise<void>;
    closeSnapshotModal?: () => void;
    closeEditSnapshotModal?: () => void;
}

/** Own the snapshot and linked transfer persistence and refresh lifecycle. */
export function useSnapshotActions({
    assets,
    refreshAssets,
    closeSnapshotModal,
    closeEditSnapshotModal,
}: UseSnapshotActionsProps) {
    const handleSubmitSnapshot = useCallback(
        async (assetId: string, snapshot: SnapshotInput) => {
            try {
                await ApiClient.addSnapshot(assetId, snapshot);
                await refreshAssets();
                closeSnapshotModal?.();
                toast.success('Snapshot added successfully');
            } catch (error) {
                console.error('Failed to add snapshot:', error);
                toast.error('Failed to add snapshot');
                throw error;
            }
        },
        [refreshAssets, closeSnapshotModal]
    );

    const handleUpdateSnapshot = useCallback(
        async (id: number, data: SnapshotInput) => {
            try {
                await ApiClient.updateSnapshot(id, data);
                await refreshAssets();
                closeEditSnapshotModal?.();
                toast.success('Snapshot updated successfully');
            } catch (error) {
                console.error('Failed to update snapshot:', error);
                toast.error('Failed to update snapshot');
                throw error;
            }
        },
        [refreshAssets, closeEditSnapshotModal]
    );

    const handleDeleteSnapshot = useCallback(
        async (id: number) => {
            try {
                const snapshot = assets
                    .flatMap(asset => asset.valueHistory)
                    .find(entry => entry.id === id);
                if (snapshot?.transferId) await ApiClient.deleteTransfer(snapshot.transferId);
                else await ApiClient.deleteSnapshot(id);
                await refreshAssets();
                closeEditSnapshotModal?.();
                toast.success('Snapshot deleted');
            } catch (error) {
                console.error('Failed to delete snapshot:', error);
                toast.error('Failed to delete snapshot');
            }
        },
        [assets, refreshAssets, closeEditSnapshotModal]
    );

    const handleImportSnapshots = useCallback(
        async (
            assetId: string,
            snapshots: SnapshotInput[]
        ): Promise<{ success: number; failed: number; errors: string[] }> => {
            try {
                const { inserted } = await ApiClient.bulkAddSnapshots(assetId, snapshots);
                await refreshAssets();
                toast.success(`Successfully imported ${inserted} snapshots`);
                return { success: inserted, failed: 0, errors: [] };
            } catch (error) {
                const message =
                    error instanceof Error ? error.message : 'Failed to import snapshots';
                toast.error(message);
                return { success: 0, failed: snapshots.length, errors: [message] };
            }
        },
        [refreshAssets]
    );

    const handleSaveTransfer = useCallback(
        async (id: string, data: TransferInput) => {
            await ApiClient.saveTransfer(id, data);
            await refreshAssets();
            toast.success('Transfer saved');
        },
        [refreshAssets]
    );

    const handleDeleteTransfer = useCallback(
        async (id: string) => {
            await ApiClient.deleteTransfer(id);
            await refreshAssets();
            toast.success('Transfer deleted');
        },
        [refreshAssets]
    );

    return {
        handleSubmitSnapshot,
        handleUpdateSnapshot,
        handleDeleteSnapshot,
        handleImportSnapshots,
        handleSaveTransfer,
        handleDeleteTransfer,
    };
}
