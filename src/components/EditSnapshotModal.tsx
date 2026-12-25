import Icon from './Icon';
import { useState } from 'react';
import ConfirmationModal from './ConfirmationModal';
import { parseValue, handleNumberInput } from '../utils';

interface EditSnapshotModalProps {
    isOpen: boolean;
    onClose: () => void;
    snapshot: {
        id: number;
        date: string;
        value: number;
        investmentChange?: number;
        notes?: string;
    } | null;
    onSubmit: (
        id: number,
        data: { date: string; value: number; investmentChange: number; notes: string }
    ) => void;
    onDelete: (id: number) => void;
}

export default function EditSnapshotModal({
    isOpen,
    onClose,
    snapshot,
    onSubmit,
    onDelete,
}: EditSnapshotModalProps) {
    const [date, setDate] = useState('');
    const [value, setValue] = useState('');
    const [investmentChange, setInvestmentChange] = useState('');
    const [notes, setNotes] = useState('');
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
        setInvestmentChange((snapshot.investmentChange || 0).toString());
        setNotes(snapshot.notes || '');
        setShowDeleteConfirm(false);
    }

    if (!isOpen || !snapshot) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(snapshot.id, {
            date: new Date(date).toISOString(),
            value: parseValue(value),
            investmentChange: parseValue(investmentChange),
            notes: notes.trim(),
        });
        onClose();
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

                        <div className="form-group">
                            <label>Investment Change</label>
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
                                Positive = money added, Negative = money withdrawn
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
                                data-testid="edit-snapshot-submit"
                            >
                                Save Changes
                            </button>
                        </div>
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
