import Select from './Select';
import ModalBase from './ModalBase';
import Icon from './Icon';
import ValuationFrequencyField from './ValuationFrequencyField';
import InitialValuationFields from './InitialValuationFields';
import { evaluateInitialValuation, newInitialValuation } from '../utils/initialValuation';
import styles from './InitialValuationFields.module.css';
import { useState } from 'react';
import type { Asset, AssetCategory, Person, ValuationFrequency, CreateAssetInput } from '../types';
import { useSettings } from '../contexts/SettingsContext';

interface AddAssetModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (asset: CreateAssetInput) => Promise<Asset | undefined>;
    editAsset?: Asset | null;
    onUpdate?: (id: string, updates: Partial<Omit<Asset, 'id' | 'valueHistory'>>) => void;
    persons: Person[];
    defaultOwnerId?: string;
}

export default function AddAssetModal({
    isOpen,
    onClose,
    onSubmit,
    editAsset,
    onUpdate,
    persons,
    defaultOwnerId,
}: AddAssetModalProps) {
    const { categories } = useSettings();
    const preferredOwner =
        persons.find(person => person.id === defaultOwnerId)?.id ?? persons[0]?.id ?? '';
    const [prevEditAssetId, setPrevEditAssetId] = useState(editAsset?.id);

    const [prevOpen, setPrevOpen] = useState(isOpen);
    const [showValuation, setShowValuation] = useState(false);
    const [draft, setDraft] = useState(newInitialValuation);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const { snapshot } = evaluateInitialValuation(draft);

    // Initialize state (logic handled in useState or prop change check)
    const [name, setName] = useState(editAsset?.name || '');
    const [category, setCategory] = useState<AssetCategory>(
        editAsset?.category || categories[0]?.key || 'stocks'
    );
    const [ownerId, setOwnerId] = useState(editAsset?.ownerId || preferredOwner);

    // Detect changes in editAsset prop (e.g. switching assets or switching between Add/Edit mode)
    if (editAsset?.id !== prevEditAssetId || isOpen !== prevOpen) {
        setPrevOpen(isOpen);
        setShowValuation(false);
        setDraft(newInitialValuation());
        setError('');
        setPrevEditAssetId(editAsset?.id);
        if (editAsset) {
            setName(editAsset.name);
            setCategory(editAsset.category);
            setOwnerId(editAsset.ownerId);
        } else {
            // Reset for Add mode
            setName('');
            setCategory(categories[0]?.key || 'stocks');
            setOwnerId(preferredOwner);
        }
    }

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (submitting || (!editAsset && showValuation && !snapshot)) return;
        const valuationFrequency = new FormData(e.currentTarget).get(
            'valuationFrequency'
        ) as ValuationFrequency;

        if (editAsset && onUpdate) {
            // When editing, only send fields that are actually editable in this view
            const updates = {
                name,
                category,
                ownerId,
                valuationFrequency,
            };
            onUpdate(editAsset.id, updates);
        } else {
            const assetData = {
                name,
                category,
                ownerId,
                valuationFrequency,
                purchaseDate:
                    showValuation && snapshot
                        ? snapshot.date
                        : new Date().toISOString().split('T')[0],
                ...(showValuation && snapshot ? { initialValuation: snapshot } : {}),
                purchaseAmount: 0,
                currentValue: 0,
            };
            setSubmitting(true);
            setError('');
            try {
                if (!(await onSubmit(assetData))) {
                    setError('Could not create your asset. Try again.');
                    return;
                }
            } catch {
                setError('Could not create your asset. Try again.');
                return;
            } finally {
                setSubmitting(false);
            }
        }

        onClose();
    };

    if (!isOpen) return null;

    const hasNoPersons = persons.length === 0;

    return (
        <ModalBase
            isOpen={isOpen}
            onClose={onClose}
            title={editAsset ? 'Edit Asset' : 'Add Asset'}
            testId="add-asset-modal"
            busy={submitting}
        >
            {hasNoPersons && !editAsset ? (
                <div className="modal-body">
                    <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
                        <Icon name="userRound" size={32} className="empty-icon" />
                        <h3 className="empty-title">No people configured</h3>
                        <p className="empty-text">
                            Before adding assets, you need to create at least one person. Go to{' '}
                            <strong>Settings → People</strong> to add family members or owners.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="form-submit"
                        style={{ opacity: 0.5, cursor: 'not-allowed' }}
                        disabled
                    >
                        Add Asset
                    </button>
                </div>
            ) : (
                <form
                    className="modal-form modal-form-fixed"
                    onSubmit={handleSubmit}
                    data-testid="add-asset-form"
                >
                    <div className="modal-fields">
                        <div className="form-group">
                            <label className="form-label" htmlFor="asset-name">
                                Asset Name
                            </label>
                            <input
                                id="asset-name"
                                type="text"
                                className="form-input"
                                placeholder="e.g., Apple Stock, Bitcoin, Apartment"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                required
                                data-testid="asset-name-input"
                            />
                        </div>

                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label" htmlFor="asset-category">
                                    Category
                                </label>
                                <Select
                                    id="asset-category"
                                    variant="field"
                                    value={category}
                                    onChange={e => setCategory(e.target.value as AssetCategory)}
                                    data-testid="asset-category-select"
                                >
                                    {categories.map(cat => (
                                        <option key={cat.key} value={cat.key}>
                                            {cat.label}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="asset-owner">
                                    Owner
                                </label>
                                <Select
                                    id="asset-owner"
                                    variant="field"
                                    value={ownerId}
                                    onChange={e => setOwnerId(e.target.value)}
                                    data-testid="asset-owner-select"
                                >
                                    {persons.map(person => (
                                        <option key={person.id} value={person.id}>
                                            {person.name}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                        </div>

                        <ValuationFrequencyField
                            key={`${editAsset?.id ?? 'new'}-${isOpen}`}
                            initial={editAsset?.valuationFrequency}
                        />
                        {!editAsset && (
                            <section className={styles.optional}>
                                <button
                                    type="button"
                                    className={styles.toggle}
                                    onClick={() => setShowValuation(previous => !previous)}
                                    aria-expanded={showValuation}
                                    disabled={submitting}
                                >
                                    Add initial valuation (optional)
                                </button>
                                {showValuation && (
                                    <InitialValuationFields
                                        draft={draft}
                                        onChange={setDraft}
                                        prefix="asset-initial"
                                        disabled={submitting}
                                    />
                                )}
                            </section>
                        )}
                        {error && (
                            <p role="alert" className="modal-error">
                                {error}
                            </p>
                        )}
                    </div>
                    <div className={`modal-actions ${styles.actions}`}>
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={onClose}
                            disabled={submitting}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="btn-primary"
                            disabled={submitting || (!editAsset && showValuation && !snapshot)}
                            data-testid="add-asset-submit"
                        >
                            {submitting ? 'Saving…' : editAsset ? 'Save Changes' : 'Add Asset'}
                        </button>
                    </div>
                </form>
            )}
        </ModalBase>
    );
}
