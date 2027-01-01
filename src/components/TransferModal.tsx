import Select from './Select';
import { useState } from 'react';
import type { Asset, Person, TransferInput } from '../types';
import { chartDate, reportDate } from '../utils/dateUtils';
import { compareSnapshots, orderedSnapshots } from '../utils/snapshotOrder';
import { formatCurrency, handleNumberInput } from '../utils';
import { useSettings } from '../contexts/SettingsContext';
import styles from './TransferModal.module.css';
import formStyles from './SnapshotForm.module.css';
import ConfirmationModal from './ConfirmationModal';
import CurrencyInput from './CurrencyInput';
import ModalBase from './ModalBase';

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
    const { currency } = useSettings();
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
    const [sourceOverride, setSourceOverride] = useState(source?.snapshot.value.toString());
    const [destinationOverride, setDestinationOverride] = useState(
        destination?.snapshot.value.toString()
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
    const sourceAsset = eligibleAssets.find(asset => asset.id === from);
    const destinationAsset = eligibleAssets.find(asset => asset.id === to);
    function beforeTransfer(asset: Asset | undefined, date: string) {
        const existing = legs.find(leg => leg.asset.id === asset?.id)?.snapshot;
        return orderedSnapshots(asset?.valueHistory ?? [])
            .filter(
                snapshot =>
                    snapshot.transferId !== id &&
                    (existing
                        ? compareSnapshots(snapshot, { ...existing, date }) < 0
                        : snapshot.date.slice(0, 10) <= date)
            )
            .at(-1);
    }
    const sourceBefore = beforeTransfer(sourceAsset, departure);
    const destinationBefore = beforeTransfer(destinationAsset, arrival);
    const transferAmount = Number(amount.replace(',', '.'));
    function estimate(before: typeof sourceBefore, change: number) {
        return before && amount.trim() && Number.isFinite(change)
            ? String(Number((before.value + change).toPrecision(15)))
            : '';
    }
    const sourceValue = sourceOverride ?? estimate(sourceBefore, -transferAmount);
    const destinationValue = destinationOverride ?? estimate(destinationBefore, transferAmount);
    const sourceValueNumber = Number(sourceValue.replace(',', '.'));
    const destinationValueNumber = Number(destinationValue.replace(',', '.'));
    const money = (value: number) => formatCurrency(value, currency, 2);
    const valid =
        from &&
        to &&
        from !== to &&
        departure &&
        arrival &&
        departure <= arrival &&
        amount.trim() &&
        Number.isFinite(transferAmount) &&
        transferAmount > 0 &&
        sourceValue.trim() &&
        Number.isFinite(sourceValueNumber) &&
        destinationValue.trim() &&
        Number.isFinite(destinationValueNumber);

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
                sourceValue: sourceValueNumber,
                destinationValue: destinationValueNumber,
                amount: transferAmount,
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
            <ModalBase
                isOpen
                onClose={onClose}
                title={editing ? 'Edit transfer' : 'Record transfer'}
                busy={saving}
                className="wide-modal"
            >
                <form className="modal-form modal-form-fixed" onSubmit={save}>
                    <div className="modal-fields">
                        <p className={`form-hint ${styles.intro}`}>
                            Review both asset balances, then record the transfer. Money between
                            included assets stays in the measured portfolio while in transit.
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
                        <div className={`form-row ${styles.assetSelectors}`}>
                            <div className="form-group">
                                <label htmlFor="transfer-source">Source asset</label>
                                <Select
                                    id="transfer-source"
                                    variant="field"
                                    value={from}
                                    required
                                    disabled={saving}
                                    onChange={event => {
                                        setFrom(event.target.value);
                                        setSourceOverride(undefined);
                                    }}
                                >
                                    <option value="">Select asset</option>
                                    {eligibleAssets
                                        .filter(asset => asset.id !== to)
                                        .map(asset => (
                                            <option value={asset.id} key={asset.id}>
                                                {assetLabel(asset)}
                                            </option>
                                        ))}
                                </Select>
                            </div>
                            <div className="form-group">
                                <label htmlFor="transfer-destination">Destination asset</label>
                                <Select
                                    id="transfer-destination"
                                    variant="field"
                                    value={to}
                                    required
                                    disabled={saving}
                                    onChange={event => {
                                        setTo(event.target.value);
                                        setDestinationOverride(undefined);
                                    }}
                                >
                                    <option value="">Select asset</option>
                                    {eligibleAssets
                                        .filter(asset => asset.id !== from)
                                        .map(asset => (
                                            <option value={asset.id} key={asset.id}>
                                                {assetLabel(asset)}
                                            </option>
                                        ))}
                                </Select>
                            </div>
                        </div>
                        <div className="form-group">
                            <label htmlFor="transfer-amount">Transfer amount</label>
                            <CurrencyInput
                                id="transfer-amount"
                                value={amount}
                                required
                                disabled={saving}
                                onChange={event => handleNumberInput(event.target.value, setAmount)}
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
                                        setSourceOverride(undefined);
                                        if (arrival < event.target.value) {
                                            setArrival(event.target.value);
                                            setDestinationOverride(undefined);
                                        }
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
                                    onChange={event => {
                                        setArrival(event.target.value);
                                        setDestinationOverride(undefined);
                                    }}
                                />
                            </div>
                        </div>
                        <section className={styles.preview} aria-label="Transfer preview">
                            <h3>Transfer preview</h3>
                            <div className={styles.ledger}>
                                {[
                                    {
                                        label: 'Source',
                                        asset: sourceAsset,
                                        before: sourceBefore,
                                        change: -transferAmount,
                                        value: sourceValue,
                                        override: sourceOverride,
                                        setValue: setSourceOverride,
                                    },
                                    {
                                        label: 'Destination',
                                        asset: destinationAsset,
                                        before: destinationBefore,
                                        change: transferAmount,
                                        value: destinationValue,
                                        override: destinationOverride,
                                        setValue: setDestinationOverride,
                                    },
                                ].map(
                                    ({
                                        label,
                                        asset,
                                        before,
                                        change,
                                        value,
                                        override,
                                        setValue,
                                    }) => (
                                        <div key={label} className={styles.leg}>
                                            <h4>{label}</h4>
                                            <div className={styles.assetName}>
                                                {asset?.name ?? 'Select asset'}
                                            </div>
                                            <div className={styles.caption}>Value before</div>
                                            <strong>{before ? money(before.value) : '—'}</strong>
                                            <small>
                                                {before
                                                    ? `As of ${chartDate.format(new Date(before.date))}`
                                                    : asset
                                                      ? 'No valuation on or before date'
                                                      : 'Select an asset above'}
                                            </small>
                                            <div className={styles.caption}>Transfer</div>
                                            <strong
                                                className={change < 0 ? styles.loss : styles.gain}
                                            >
                                                {asset &&
                                                amount.trim() &&
                                                Number.isFinite(change) &&
                                                transferAmount > 0
                                                    ? `${change > 0 ? '+' : ''}${money(change)}`
                                                    : '—'}
                                            </strong>
                                            <div className={`${styles.after} form-group`}>
                                                <label
                                                    htmlFor={`transfer-${label.toLowerCase()}-value`}
                                                >
                                                    {label} value after transfer
                                                </label>
                                                <CurrencyInput
                                                    id={`transfer-${label.toLowerCase()}-value`}
                                                    value={value}
                                                    required
                                                    disabled={saving}
                                                    onChange={event =>
                                                        handleNumberInput(
                                                            event.target.value,
                                                            setValue,
                                                            true
                                                        )
                                                    }
                                                />
                                                <div className={styles.estimate}>
                                                    <small>
                                                        {override === undefined
                                                            ? 'Calculated estimate'
                                                            : 'Manual value'}
                                                    </small>
                                                    {override !== undefined && before && (
                                                        <button
                                                            type="button"
                                                            disabled={saving}
                                                            aria-label={`Reset ${label.toLowerCase()} estimate`}
                                                            onClick={() => setValue(undefined)}
                                                        >
                                                            Reset
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )
                                )}
                            </div>
                            <p>
                                Edit either value after transfer to reflect market changes or fees.
                            </p>
                        </section>
                        <details
                            className={formStyles.notes}
                            open={Boolean(source?.snapshot.notes || destination?.snapshot.notes)}
                        >
                            <summary>Notes (optional)</summary>
                            <textarea
                                id="transfer-notes"
                                aria-label="Notes (optional)"
                                value={notes}
                                onChange={event => setNotes(event.target.value)}
                                rows={2}
                                disabled={saving}
                            />
                        </details>
                        {error && (
                            <p role="alert" className="modal-error">
                                {error}
                            </p>
                        )}
                    </div>
                    <div className="modal-actions">
                        {editing && (
                            <button
                                type="button"
                                className="modal-link modal-link-danger"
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
                        <button type="submit" className="btn-primary" disabled={saving || !valid}>
                            {saving ? 'Saving…' : 'Save transfer'}
                        </button>
                    </div>
                </form>
            </ModalBase>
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
