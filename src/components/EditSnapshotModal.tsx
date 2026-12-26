import Icon from './Icon';
import { useState } from 'react';
import ConfirmationModal from './ConfirmationModal';
import { parseValue, handleNumberInput } from '../utils';
import type { SnapshotInput, ValueEntry } from '../types';

interface EditSnapshotModalProps {
    isOpen: boolean;
    onClose: () => void;
    snapshot: (ValueEntry & { id: number }) | null;
    isFirst?: boolean;
    onSubmit: (id: number, data: SnapshotInput) => void | Promise<void>;
    onDelete: (id: number) => void;
}

export default function EditSnapshotModal({
    isOpen,
    onClose,
    snapshot,
    isFirst,
    onSubmit,
    onDelete,
}: EditSnapshotModalProps) {
    const [date, setDate] = useState('');
    const [value, setValue] = useState('');
    const [investmentChange, setInvestmentChange] = useState('');
    const [notes, setNotes] = useState('');
    const [flowKind, setFlowKind] = useState<'opening' | 'external' | 'legacy'>('legacy');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    // Track previous snapshot ID to update state when it changes
    // This assumes the modal remounts or snapshot prop changes when opening a different one.
    // Since we also check isOpen in the parent, we can rely on ID changes.
    const [prevSnapshotId, setPrevSnapshotId] = useState<number | null>(null);

    // If we have a snapshot and it's different from the one we have initialized, update state
    if (snapshot && snapshot.id !== prevSnapshotId) {
        setPrevSnapshotId(snapshot.id);
        setDate(snapshot.date.split('T')[0]);
        setValue(snapshot.value.toString());
        setInvestmentChange(
            snapshot.flowKind === 'opening'
                ? (snapshot.openingCapital?.toString() ?? '')
                : (snapshot.investmentChange || 0).toString()
        );
        setFlowKind(
            snapshot.flowKind === 'opening' || snapshot.flowKind === 'external'
                ? snapshot.flowKind
                : 'legacy'
        );
        setNotes(snapshot.notes || '');
        setShowDeleteConfirm(false);
        setError('');
    }

    if (!isOpen || !snapshot) return null;
    const isOpening = flowKind === 'opening';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
            await onSubmit(snapshot.id, {
                date: new Date(date).toISOString(),
                value: parseValue(value),
                investmentChange: isOpening ? 0 : parseValue(investmentChange),
                flowKind: flowKind === 'legacy' ? null : flowKind,
                openingCapital:
                    isOpening && investmentChange.trim() ? parseValue(investmentChange) : null,
                notes: notes.trim(),
            });
            onClose();
        } catch (failure) {
            setError(
                failure instanceof Error ? failure.message : 'Failed to save Snapshot. Try again.'
            );
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = () => {
        onDelete(snapshot.id);
        onClose();
    };

    return (
        <>
            <div className="modal-overlay" onClick={onClose} data-testid="edit-snapshot-modal">
                <div className="modal" onClick={e => e.stopPropagation()}>
                    <div className="modal-header">
                        <h2 className="modal-title">Edit Snapshot</h2>
                        <button className="modal-close" aria-label="Close modal" onClick={onClose}>
                            <Icon name="close" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="modal-form">
                        <div className="form-group">
                            <label>Date</label>
                            <input
                                type="date"
                                value={date}
                                onChange={e => setDate(e.target.value)}
                                required
                                data-testid="edit-snapshot-date"
                            />
                        </div>

                        <div className="form-group">
                            <label>Value</label>
                            <input
                                type="text"
                                inputMode="decimal"
                                value={value}
                                onChange={e => handleNumberInput(e.target.value, setValue)}
                                onFocus={e => e.target.select()}
                                required
                                data-testid="edit-snapshot-value"
                            />
                        </div>

                        {(isFirst || isOpening) && (
                            <div className="form-group">
                                <label htmlFor="edit-snapshot-kind">First valuation type</label>
                                <select
                                    id="edit-snapshot-kind"
                                    className="form-select"
                                    value={flowKind}
                                    onChange={event =>
                                        setFlowKind(
                                            event.target.value as 'opening' | 'external' | 'legacy'
                                        )
                                    }
                                >
                                    <option value="legacy">Legacy / unknown classification</option>
                                    <option value="opening">Existing holding</option>
                                    <option value="external">New funding on this date</option>
                                </select>
                            </div>
                        )}

                        <div className="form-group">
                            <label>
                                {isOpening ? 'Historical Invested Capital' : 'Investment Change'}
                            </label>
                            <input
                                type="text"
                                inputMode="decimal"
                                value={investmentChange}
                                onChange={e =>
                                    handleNumberInput(e.target.value, setInvestmentChange, true)
                                }
                                onBlur={() => {
                                    // Clean up trailing delimiter or standalone minus
                                    if (
                                        investmentChange === '-' ||
                                        investmentChange.endsWith('.') ||
                                        investmentChange.endsWith(',')
                                    ) {
                                        setInvestmentChange(prev => prev.replace(/[-.,]+$/, ''));
                                    }
                                }}
                                onFocus={e => e.target.select()}
                            />
                            <small className="form-hint">
                                {isOpening
                                    ? 'Historical capital may be unknown if blank.'
                                    : 'Positive = money added, Negative = money withdrawn'}
                            </small>
                        </div>

                        <div className="form-group">
                            <label>Notes</label>
                            <textarea
                                value={notes}
                                onChange={e => setNotes(e.target.value)}
                                rows={2}
                            />
                        </div>

                        <div className="modal-actions">
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setShowDeleteConfirm(true)}
                                data-testid="edit-snapshot-delete-btn"
                            >
                                Delete
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={saving}
                                data-testid="edit-snapshot-submit"
                            >
                                {saving ? 'Saving…' : 'Save Changes'}
                            </button>
                        </div>
                        {error && <p role="alert">{error}</p>}
                    </form>
                </div>
            </div>

            <ConfirmationModal
                isOpen={showDeleteConfirm}
                onClose={() => setShowDeleteConfirm(false)}
                onConfirm={handleDelete}
                title="Delete Snapshot"
                message="Are you sure you want to delete this snapshot? This action cannot be undone."
                confirmLabel="Delete"
                isDangerous={true}
            />
        </>
    );
}
