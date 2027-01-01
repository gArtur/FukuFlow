import Select from './Select';
import { useRef, useState } from 'react';
import ModalBase from './ModalBase';
import CurrencyInput from './CurrencyInput';
import SnapshotPreview from './SnapshotPreview';
import formStyles from './SnapshotForm.module.css';
import { previewSnapshot } from '../utils/previewSnapshot';
import { useSettings } from '../contexts/SettingsContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { formatCurrency, parseValue, handleNumberInput } from '../utils';
import { chartDate } from '../utils/dateUtils';
import ConfirmationModal from './ConfirmationModal';
import type { Asset, SnapshotInput, ValueEntry } from '../types';

interface EditSnapshotModalProps {
    isOpen: boolean;
    onClose: () => void;
    snapshot: (ValueEntry & { id: number }) | null;
    isFirst?: boolean;
    asset: Asset;
    onSubmit: (id: number, data: SnapshotInput) => void | Promise<void>;
    onDelete: (id: number) => void;
}

export default function EditSnapshotModal({
    isOpen,
    onClose,
    snapshot,
    isFirst,
    asset,
    onSubmit,
    onDelete,
}: EditSnapshotModalProps) {
    const initialFocus = useRef<HTMLInputElement>(null);
    const { currency } = useSettings();
    const { isHidden } = usePrivacy();
    const [date, setDate] = useState('');
    const [value, setValue] = useState('');
    const [investmentChange, setInvestmentChange] = useState('');
    const [notes, setNotes] = useState('');
    const [flowKind, setFlowKind] = useState<'opening' | 'external' | 'legacy'>('legacy');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    // Reinitialize when reopening or choosing a different snapshot.
    const [prevSnapshotId, setPrevSnapshotId] = useState<number | null>(null);

    if (!isOpen && prevSnapshotId !== null) setPrevSnapshotId(null);
    if (isOpen && snapshot && snapshot.id !== prevSnapshotId) {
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
    const draft: SnapshotInput = {
        date,
        value: parseValue(value),
        investmentChange: isOpening ? 0 : parseValue(investmentChange),
        flowKind: flowKind === 'legacy' ? null : flowKind,
        openingCapital: isOpening && investmentChange.trim() ? parseValue(investmentChange) : null,
        notes: notes.trim(),
    };
    const preview = value.trim() ? previewSnapshot(asset, draft, snapshot.id) : null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
            await onSubmit(snapshot.id, { ...draft, date: new Date(date).toISOString() });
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
            <ModalBase
                isOpen={isOpen}
                onClose={onClose}
                title="Edit Snapshot"
                busy={saving}
                initialFocus={initialFocus}
                testId="edit-snapshot-modal"
            >
                <form onSubmit={handleSubmit} className="modal-form modal-form-fixed">
                    <div className="modal-fields">
                        <div className="snapshot-info">
                            <div className="snapshot-asset-name">{asset.name}</div>
                            <div className="snapshot-stat">
                                <span className="stat-label">Recorded value</span>
                                <span className="stat-value">
                                    {isHidden
                                        ? '••••'
                                        : formatCurrency(snapshot.value, currency, 2)}
                                </span>
                                <small className="form-hint">
                                    {chartDate.format(new Date(snapshot.date))}
                                </small>
                            </div>
                        </div>
                        <div className="form-group">
                            <label htmlFor="edit-snapshot-date">Date</label>
                            <input
                                id="edit-snapshot-date"
                                type="date"
                                value={date}
                                onChange={e => setDate(e.target.value)}
                                required
                                data-testid="edit-snapshot-date"
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="edit-snapshot-value">Current Value</label>
                            <CurrencyInput
                                id="edit-snapshot-value"
                                ref={initialFocus}
                                value={value}
                                onChange={e => handleNumberInput(e.target.value, setValue)}
                                onFocus={e => e.target.select()}
                                required
                                data-testid="edit-snapshot-value"
                            />
                            {preview && <SnapshotPreview preview={preview} />}
                        </div>

                        {(isFirst || isOpening) && (
                            <div className="form-group">
                                <label htmlFor="edit-snapshot-kind">First valuation type</label>
                                <Select
                                    id="edit-snapshot-kind"
                                    variant="field"
                                    value={flowKind}
                                    onChange={event =>
                                        setFlowKind(
                                            event.target.value as 'opening' | 'external' | 'legacy'
                                        )
                                    }
                                >
                                    <option value="legacy">Unknown (older record)</option>
                                    <option value="opening">Existing holding</option>
                                    <option value="external">New funding on this date</option>
                                </Select>
                            </div>
                        )}

                        <div className="form-group">
                            <label htmlFor="edit-snapshot-investment">
                                {isOpening ? 'Historical Invested Capital' : 'Investment Change'}
                            </label>
                            <CurrencyInput
                                id="edit-snapshot-investment"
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
                                    : 'Positive to add, negative to withdraw'}
                            </small>
                        </div>

                        <details
                            className={formStyles.notes}
                            open={Boolean(snapshot.notes) || undefined}
                        >
                            <summary>Notes (optional)</summary>
                            <textarea
                                aria-label="Notes (optional)"
                                value={notes}
                                onChange={e => setNotes(e.target.value)}
                                rows={2}
                            />
                        </details>
                        {error && (
                            <p role="alert" className="modal-error">
                                {error}
                            </p>
                        )}
                    </div>
                    <div className="modal-actions">
                        <button
                            type="button"
                            className="modal-link modal-link-danger"
                            disabled={saving}
                            onClick={() => setShowDeleteConfirm(true)}
                            data-testid="edit-snapshot-delete-btn"
                        >
                            Delete
                        </button>
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={onClose}
                            disabled={saving}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="btn-primary"
                            disabled={saving || !value.trim()}
                            data-testid="edit-snapshot-submit"
                        >
                            {saving ? 'Saving…' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </ModalBase>

            <ConfirmationModal
                isOpen={showDeleteConfirm}
                onClose={() => setShowDeleteConfirm(false)}
                onConfirm={handleDelete}
                title="Delete Snapshot"
                message={
                    <>
                        <p>
                            {chartDate.format(new Date(snapshot.date))} ·{' '}
                            {isHidden ? '••••' : formatCurrency(snapshot.value, currency, 2)}
                        </p>
                        <p>
                            Deleting this snapshot will update the asset’s history and calculated
                            returns.
                        </p>
                    </>
                }
                confirmLabel="Delete snapshot"
                isDangerous={true}
            />
        </>
    );
}
