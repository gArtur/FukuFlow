import { useState } from 'react';
import type { Asset, Person, TransferInput } from '../types';
import { reportDate } from '../utils/dateUtils';
import ConfirmationModal from './ConfirmationModal';
import Icon from './Icon';

interface Props {
    id: string;
    assets: Asset[];
    persons: Person[];
    sourceAssetId?: string;
    editing?: boolean;
    onClose: () => void;
    onSave: (id: string, transfer: TransferInput) => Promise<void>;
    onDelete: (id: string) => Promise<void>;
}

export default function TransferModal({
    id,
    assets,
    persons,
    sourceAssetId,
    editing,
    onClose,
    onSave,
    onDelete,
}: Props) {
    const legs = assets.flatMap(asset =>
        asset.valueHistory
            .filter(snapshot => snapshot.transferId === id)
            .map(snapshot => ({ asset, snapshot }))
    );
    const source = legs.find(leg => (leg.snapshot.investmentChange ?? 0) < 0);
    const destination = legs.find(leg => (leg.snapshot.investmentChange ?? 0) > 0);
    const [from, setFrom] = useState(source?.asset.id ?? sourceAssetId ?? '');
    const [to, setTo] = useState(destination?.asset.id ?? '');
    const [departure, setDeparture] = useState(source?.snapshot.date.slice(0, 10) ?? reportDate());
    const [arrival, setArrival] = useState(destination?.snapshot.date.slice(0, 10) ?? departure);
    const [sourceValue, setSourceValue] = useState(source?.snapshot.value.toString() ?? '');
    const [destinationValue, setDestinationValue] = useState(
        destination?.snapshot.value.toString() ?? ''
    );
    const [amount, setAmount] = useState(
        Math.abs(
            source?.snapshot.investmentChange ?? destination?.snapshot.investmentChange ?? 0
        ).toString()
    );
    const [notes, setNotes] = useState(source?.snapshot.notes ?? destination?.snapshot.notes ?? '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(false);
    const eligibleAssets = assets.filter(asset => asset.valueHistory.length > 0);
    const valid =
        from &&
        to &&
        from !== to &&
        departure &&
        arrival &&
        departure <= arrival &&
        amount.trim() &&
        Number.isFinite(Number(amount)) &&
        Number(amount) > 0 &&
        sourceValue.trim() &&
        Number.isFinite(Number(sourceValue)) &&
        destinationValue.trim() &&
        Number.isFinite(Number(destinationValue));

    async function save(event: React.FormEvent) {
        event.preventDefault();
        if (!valid || saving) return;
        setSaving(true);
        setError('');
        try {
            await onSave(id, {
                sourceAssetId: from,
                destinationAssetId: to,
                sourceDate: departure,
                destinationDate: arrival,
                sourceValue: Number(sourceValue),
                destinationValue: Number(destinationValue),
                amount: Number(amount),
                notes: notes.trim(),
            });
            onClose();
        } catch (failure) {
            setError(
                failure instanceof Error ? failure.message : 'Failed to save transfer. Try again.'
            );
        } finally {
            setSaving(false);
        }
    }

    async function remove() {
        setConfirmDelete(false);
        setSaving(true);
        setError('');
        try {
            await onDelete(id);
            onClose();
        } catch (failure) {
            setError(
                failure instanceof Error ? failure.message : 'Failed to delete transfer. Try again.'
            );
        } finally {
            setSaving(false);
        }
    }

    function assetLabel(asset: Asset) {
        return `${asset.name} (${persons.find(person => person.id === asset.ownerId)?.name ?? 'Unknown owner'})`;
    }

    return (
        <>
            <div className="modal-overlay" onClick={saving ? undefined : onClose}>
                <div
                    className="modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="transfer-heading"
                    onClick={event => event.stopPropagation()}
                >
                    <div className="modal-header">
                        <h2 className="modal-title" id="transfer-heading">
                            {editing ? 'Edit transfer' : 'Record transfer'}
                        </h2>
                        <button
                            type="button"
                            className="modal-close"
                            aria-label="Close transfer"
                            disabled={saving}
                            onClick={onClose}
                        >
                            <Icon name="close" />
                        </button>
                    </div>
                    <form className="modal-form" onSubmit={save}>
                        <p className="form-hint">
                            Record the post-transfer value of both assets. Money between included
                            assets stays inside the measured portfolio, including while in transit.
                        </p>
                        {editing &&
                            (!source ||
                                !destination ||
                                legs.length !== 2 ||
                                legs.some(leg => leg.snapshot.transferComplete === false)) && (
                                <p role="status">
                                    This movement is incomplete. Repair both sides or delete the
                                    remaining movement.
                                </p>
                            )}
                        <div className="form-group">
                            <label htmlFor="transfer-source">Source asset</label>
                            <select
                                id="transfer-source"
                                className="form-select"
                                value={from}
                                required
                                disabled={saving}
                                onChange={event => setFrom(event.target.value)}
                            >
                                <option value="">Select asset</option>
                                {eligibleAssets
                                    .filter(asset => asset.id !== to)
                                    .map(asset => (
                                        <option value={asset.id} key={asset.id}>
                                            {assetLabel(asset)}
                                        </option>
                                    ))}
                            </select>
                        </div>
                        <div className="form-group">
                            <label htmlFor="transfer-destination">Destination asset</label>
                            <select
                                id="transfer-destination"
                                className="form-select"
                                value={to}
                                required
                                disabled={saving}
                                onChange={event => setTo(event.target.value)}
                            >
                                <option value="">Select asset</option>
                                {eligibleAssets
                                    .filter(asset => asset.id !== from)
                                    .map(asset => (
                                        <option value={asset.id} key={asset.id}>
                                            {assetLabel(asset)}
                                        </option>
                                    ))}
                            </select>
                        </div>
                        <div className="form-group">
                            <label htmlFor="transfer-amount">Transfer amount</label>
                            <input
                                id="transfer-amount"
                                type="number"
                                step="any"
                                min="0"
                                value={amount}
                                required
                                disabled={saving}
                                onChange={event => setAmount(event.target.value)}
                            />
                        </div>
                        <div className="form-row">
                            <div className="form-group">
                                <label htmlFor="transfer-departure">Departure date</label>
                                <input
                                    id="transfer-departure"
                                    type="date"
                                    value={departure}
                                    required
                                    disabled={saving}
                                    onChange={event => {
                                        setDeparture(event.target.value);
                                        if (arrival < event.target.value)
                                            setArrival(event.target.value);
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label htmlFor="transfer-arrival">Arrival date</label>
                                <input
                                    id="transfer-arrival"
                                    type="date"
                                    min={departure}
                                    value={arrival}
                                    required
                                    disabled={saving}
                                    onChange={event => setArrival(event.target.value)}
                                />
                            </div>
                        </div>
                        <div className="form-row">
                            <div className="form-group">
                                <label htmlFor="transfer-source-value">
                                    Source value after transfer
                                </label>
                                <input
                                    id="transfer-source-value"
                                    type="number"
                                    step="any"
                                    value={sourceValue}
                                    required
                                    disabled={saving}
                                    onChange={event => setSourceValue(event.target.value)}
                                />
                            </div>
                            <div className="form-group">
                                <label htmlFor="transfer-destination-value">
                                    Destination value after transfer
                                </label>
                                <input
                                    id="transfer-destination-value"
                                    type="number"
                                    step="any"
                                    value={destinationValue}
                                    required
                                    disabled={saving}
                                    onChange={event => setDestinationValue(event.target.value)}
                                />
                            </div>
                        </div>
                        <div className="form-group">
                            <label htmlFor="transfer-notes">Notes (optional)</label>
                            <textarea
                                id="transfer-notes"
                                value={notes}
                                onChange={event => setNotes(event.target.value)}
                                rows={2}
                                disabled={saving}
                            />
                        </div>
                        {error && <p role="alert">{error}</p>}
                        <div className="modal-actions">
                            {editing && (
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    disabled={saving}
                                    onClick={() => setConfirmDelete(true)}
                                >
                                    Delete transfer
                                </button>
                            )}
                            <button
                                type="button"
                                className="btn-secondary"
                                disabled={saving}
                                onClick={onClose}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={saving || !valid}
                            >
                                {saving ? 'Saving…' : 'Save transfer'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
            <ConfirmationModal
                isOpen={confirmDelete}
                onClose={() => setConfirmDelete(false)}
                onConfirm={remove}
                title="Delete transfer?"
                message="Delete both linked snapshots and recalculate both assets?"
                confirmLabel="Delete"
                isDangerous
            />
        </>
    );
}
