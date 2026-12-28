import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { toast } from 'react-hot-toast';
import type { Asset, AssetCategory, ValuationFrequency, Person, CreateAssetInput } from '../types';
import { useSettings } from '../contexts/SettingsContext';
import { useSnapshotActions } from '../hooks/useSnapshotActions';
import { formatCurrency } from '../utils';
import { hasKnownAssetValue } from '../utils/assetGain';
import { newUuid } from '../utils/uuid';
import { calculateLifetimeGain } from '../utils/performance';
import { CURRENCY_OPTIONS, THEME_OPTIONS } from '../constants/settingsOptions';
import Icon from './Icon';
import InitialValuationFields from './InitialValuationFields';
import {
    evaluateInitialValuation,
    newInitialValuation,
    type InitialValuationDraft,
} from '../utils/initialValuation';
import ValuationFrequencyField from './ValuationFrequencyField';
import styles from './Onboarding.module.css';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onComplete: () => void | Promise<void>;
    persons: Person[];
    assets: Asset[];
    addPerson: (name: string, id?: string) => Promise<Person | undefined>;
    updatePerson: (id: string, updates: { name: string }) => Promise<boolean>;
    deletePerson: (id: string) => Promise<boolean>;
    addAsset: (asset: CreateAssetInput) => Promise<Asset | undefined>;
    updateAsset: (
        id: string,
        updates: Partial<Omit<Asset, 'id' | 'valueHistory'>>
    ) => Promise<boolean>;
    deleteAsset: (id: string) => Promise<boolean>;
    refreshAssets: () => Promise<void>;
    initialOwnerId?: string;
}

const steps = ['preferences', 'people', 'asset', 'review'] as const;
type Step = (typeof steps)[number];
const titles = {
    preferences: 'Set up your portfolio',
    people: 'Who owns the assets?',
    asset: 'Add your assets',
    review: 'Your portfolio is ready',
};
const progressKey = 'onboardingProgress';
interface Progress extends InitialValuationDraft {
    step: Step;
    personName: string;
    editingPersonId: string;
    pendingPersonId: string;
    editingAssetId: string;
    pendingAssetId: string;
    ownerId: string;
    assetName: string;
    category: AssetCategory;
    valuationFrequency: ValuationFrequency;
}

function loadProgress(persons: Person[]): Partial<Progress> {
    try {
        const draft = JSON.parse(localStorage.getItem(progressKey) || '{}');
        return {
            ...draft,
            ...(draft.editingPersonId === undefined && persons.length > 0
                ? { personName: '' }
                : {}),
            flowKind: draft.flowKind === 'external' ? 'external' : 'opening',
            step:
                draft.step === 'value'
                    ? 'asset'
                    : steps.includes(draft.step)
                      ? draft.step
                      : 'preferences',
            // Older drafts stored the entire created asset after a successful POST.
            editingAssetId: draft.editingAssetId || draft.createdAsset?.id || '',
        };
    } catch {
        return {};
    }
}

function storeProgress(progress: Progress) {
    try {
        localStorage.setItem(progressKey, JSON.stringify(progress));
    } catch {
        /* storage unavailable */
    }
}

function initials(name: string) {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(word => word[0])
        .join('')
        .toUpperCase();
}

function PortfolioPreview({
    persons,
    assets,
    currency,
    busy,
    onEditPerson,
    onEditAsset,
    onDeleteAsset,
    review = false,
}: {
    persons: Person[];
    assets: Asset[];
    currency: string;
    busy: boolean;
    onEditPerson?: (person: Person) => void;
    onEditAsset?: (asset: Asset) => void;
    onDeleteAsset?: (asset: Asset) => void;
    review?: boolean;
}) {
    const known = assets.filter(hasKnownAssetValue);
    const total = known.reduce((sum, asset) => sum + asset.currentValue, 0);
    const missing = assets.length - known.length;
    const [expanded, setExpanded] = useState(review);
    return (
        <section className={styles.preview} aria-label="Portfolio preview">
            <div className={styles.previewDesktopLabel}>Your portfolio</div>
            <button
                type="button"
                className={styles.previewToggle}
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
            >
                <span className={styles.previewToggleLabel}>
                    Your portfolio
                    {!expanded && (
                        <small>
                            {persons.length} {persons.length === 1 ? 'person' : 'people'},{' '}
                            {assets.length} {assets.length === 1 ? 'asset' : 'assets'}
                        </small>
                    )}
                </span>
                <strong>
                    {known.length || !assets.length
                        ? formatCurrency(total, currency, 2)
                        : 'Awaiting valuation'}
                </strong>
                <span className={styles.previewChevron} aria-hidden="true" />
            </button>
            <div className={styles.previewBody} data-expanded={expanded}>
                <div className={styles.previewWorth}>
                    <span>Total Worth</span>
                    <strong data-testid="onboarding-total-worth" aria-live="polite">
                        {known.length || !assets.length ? formatCurrency(total, currency, 2) : '—'}
                    </strong>
                    <span>
                        {persons.length} {persons.length === 1 ? 'person' : 'people'},{' '}
                        {assets.length} {assets.length === 1 ? 'asset' : 'assets'}
                    </span>
                    {missing > 0 && (
                        <small>
                            {missing} {missing === 1 ? 'asset awaiting' : 'assets awaiting'}{' '}
                            valuation
                        </small>
                    )}
                </div>
                {persons.length === 0 && <p>Add people to see your portfolio take shape.</p>}
                {persons.map(person => {
                    const owned = assets.filter(asset => asset.ownerId === person.id);
                    return (
                        <section className={styles.ownerGroup} key={person.id}>
                            <div className={styles.ownerHeading}>
                                <span className={styles.initials} aria-hidden="true">
                                    {initials(person.name)}
                                </span>
                                <strong>{person.name}</strong>
                                {onEditPerson && (
                                    <button
                                        type="button"
                                        className={styles.textButton}
                                        disabled={busy}
                                        onClick={() => onEditPerson(person)}
                                        aria-label={`Edit ${person.name}`}
                                    >
                                        Edit
                                    </button>
                                )}
                            </div>
                            {owned.length === 0 && <p className={styles.noAssets}>No assets yet</p>}
                            {owned.map(asset => (
                                <div className={styles.assetRow} key={asset.id}>
                                    <div className={styles.assetDescription}>
                                        <strong>{asset.name}</strong>
                                        <small>
                                            {hasKnownAssetValue(asset)
                                                ? formatCurrency(asset.currentValue, currency, 2)
                                                : 'Awaiting valuation'}
                                        </small>
                                    </div>
                                    {onEditAsset && (
                                        <button
                                            type="button"
                                            className={styles.textButton}
                                            disabled={busy}
                                            onClick={() => onEditAsset(asset)}
                                            aria-label={`Edit ${asset.name}`}
                                        >
                                            {hasKnownAssetValue(asset) ? 'Edit' : 'Add value'}
                                        </button>
                                    )}
                                    {onDeleteAsset && (
                                        <button
                                            type="button"
                                            className={styles.removeButton}
                                            disabled={busy}
                                            onClick={() => onDeleteAsset(asset)}
                                            aria-label={`Remove ${asset.name}`}
                                        >
                                            <Icon name="close" size={16} />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </section>
                    );
                })}
            </div>
        </section>
    );
}

export default function OnboardingWizard({
    isOpen,
    onClose,
    onComplete,
    persons,
    assets,
    addPerson,
    updatePerson,
    deletePerson,
    addAsset,
    updateAsset,
    deleteAsset,
    refreshAssets,
    initialOwnerId,
}: Props) {
    const { categories, currency, setCurrency, theme, setTheme } = useSettings();
    const [draft, setDraft] = useState<Progress>(() => ({
        ...newInitialValuation(),
        step: 'preferences',
        personName: persons.length ? '' : 'Me',
        editingPersonId: '',
        pendingPersonId: '',
        editingAssetId: '',
        pendingAssetId: '',
        ownerId: initialOwnerId || '',
        assetName: '',
        category: categories[0]?.key ?? 'stocks',
        valuationFrequency: 'monthly',
        ...loadProgress(persons),
    }));
    const { handleSubmitSnapshot, handleUpdateSnapshot } = useSnapshotActions({
        assets,
        refreshAssets,
    });
    const [submitting, setSubmitting] = useState(false);
    const submissionLock = useRef(false);
    const focusAfterSave = useRef<'person' | 'asset' | null>(null);
    const [error, setError] = useState('');
    const [confirmRemove, setConfirmRemove] = useState<Asset | Person | null>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const grid = useRef<HTMLDivElement>(null);
    const errorMessage = useRef<HTMLParagraphElement>(null);
    const removalMessage = useRef<HTMLDivElement>(null);
    const assetNameInput = useRef<HTMLInputElement>(null);
    const personNameInput = useRef<HTMLInputElement>(null);
    const stepNumber = steps.indexOf(draft.step) + 1;
    const owner = persons.find(person => person.id === draft.ownerId) ?? persons[0];
    const selectedCategory =
        categories.find(category => category.key === draft.category) ?? categories[0];
    const editingAsset = assets.find(
        asset => asset.id === (draft.editingAssetId || draft.pendingAssetId)
    );
    const first =
        editingAsset?.valueHistory.length === 1 ? editingAsset.valueHistory[0] : undefined;
    const canEditValuation =
        !editingAsset?.valueHistory.length ||
        Boolean(first?.id && (first.flowKind === 'opening' || first.flowKind === 'external'));
    const { snapshot, currentValue, investedCapital } = evaluateInitialValuation(draft);
    const { lifetimeReturn } = calculateLifetimeGain(
        currentValue,
        investedCapital ?? 0,
        investedCapital !== null
    );
    const hasValuationInput = Boolean(draft.value.trim() || draft.invested.trim());
    const incompleteAsset = Boolean(
        draft.assetName.trim() || hasValuationInput || draft.editingAssetId || draft.pendingAssetId
    );

    function patch(updates: Partial<Progress>) {
        setDraft(previous => ({ ...previous, ...updates }));
    }

    function navigate(step: Step) {
        setError('');
        setConfirmRemove(null);
        patch({ step });
    }

    useLayoutEffect(() => {
        const element = dialog.current;
        if (!isOpen || !element) return;
        const trigger = document.activeElement;
        element.showModal?.();
        return () => {
            element.close?.();
            if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
        };
    }, [isOpen]);
    useEffect(() => {
        if (isOpen) {
            heading.current?.focus({ preventScroll: true });
            if (grid.current) grid.current.scrollTop = 0;
        }
    }, [isOpen, draft.step]);
    useEffect(() => {
        if (isOpen) storeProgress(draft);
    }, [isOpen, draft]);

    useEffect(() => {
        if (!submitting && focusAfterSave.current) {
            const input =
                focusAfterSave.current === 'asset'
                    ? assetNameInput.current
                    : personNameInput.current;
            if (focusAfterSave.current === 'asset') {
                if (grid.current) grid.current.scrollTop = 0;
                input?.focus({ preventScroll: true });
            } else input?.focus();
            focusAfterSave.current = null;
        }
    }, [submitting]);
    useEffect(() => {
        if (error) errorMessage.current?.focus();
    }, [error]);
    useEffect(() => {
        if (confirmRemove) removalMessage.current?.focus();
    }, [confirmRemove]);

    if (!isOpen) return null;

    async function perform(action: () => Promise<void>, message: string) {
        if (submissionLock.current) return;
        submissionLock.current = true;
        setSubmitting(true);
        setError('');
        try {
            await action();
        } catch {
            setError(message);
        } finally {
            submissionLock.current = false;
            setSubmitting(false);
        }
    }

    function savePreference(save: () => Promise<boolean>, field: string) {
        void perform(async () => {
            if (!(await save())) throw new Error();
        }, `Could not save your ${field}. Try again.`);
    }

    function editPerson(person: Person) {
        if (draft.editingPersonId === person.id || draft.pendingPersonId === person.id) {
            personNameInput.current?.focus();
            return;
        }
        if (
            draft.pendingPersonId ||
            (draft.personName.trim() && draft.editingPersonId !== person.id)
        ) {
            setError('Save or clear the current name before editing another person.');
            return;
        }
        patch({
            step: 'people',
            personName: person.name,
            editingPersonId: person.id,
            pendingPersonId: '',
        });
        setError('');
        if (draft.step === 'people') personNameInput.current?.focus();
    }

    function savePerson(advance = false) {
        const name = draft.personName.trim();
        if (
            !name &&
            advance &&
            persons.length &&
            !draft.pendingPersonId &&
            !draft.editingPersonId
        ) {
            navigate('asset');
            return;
        }
        if (!name) {
            setError('Enter a person name before continuing.');
            return;
        }
        void perform(async () => {
            if (draft.editingPersonId) {
                if (!(await updatePerson(draft.editingPersonId, { name }))) throw new Error();
            } else {
                const id = draft.pendingPersonId || newUuid();
                storeProgress({ ...draft, pendingPersonId: id });
                patch({ pendingPersonId: id });
                const person =
                    persons.find(person => person.id === id) || (await addPerson(name, id));
                if (!person) throw new Error();
                if (person.name !== name && !(await updatePerson(person.id, { name })))
                    throw new Error();
                patch({ ownerId: owner?.id || person.id });
            }
            patch({
                personName: '',
                editingPersonId: '',
                pendingPersonId: '',
                ...(advance ? { step: 'asset' } : {}),
            });
            toast.dismiss();
            if (!advance) focusAfterSave.current = 'person';
        }, 'Could not save your owner. Try again.');
    }

    function editAsset(asset: Asset) {
        if (draft.editingAssetId === asset.id || draft.pendingAssetId === asset.id) {
            assetNameInput.current?.focus();
            return;
        }
        if (draft.pendingAssetId || (incompleteAsset && draft.editingAssetId !== asset.id)) {
            setError('Save or clear the current asset form before editing another asset.');
            return;
        }
        const initial = asset.valueHistory.length === 1 ? asset.valueHistory[0] : undefined;
        const editable =
            initial?.id && (initial.flowKind === 'opening' || initial.flowKind === 'external');
        patch({
            step: 'asset',
            editingAssetId: asset.id,
            pendingAssetId: '',
            assetName: asset.name,
            ownerId: asset.ownerId,
            category: asset.category,
            valuationFrequency: asset.valuationFrequency ?? 'monthly',
            ...(editable
                ? {
                      value: String(initial.value),
                      invested: String(
                          (initial.flowKind === 'opening'
                              ? initial.openingCapital
                              : initial.investmentChange) ?? ''
                      ),
                      date: initial.date.slice(0, 10),
                      flowKind: initial.flowKind === 'external' ? 'external' : 'opening',
                  }
                : newInitialValuation()),
        });
        setError('');
        if (draft.step === 'asset') assetNameInput.current?.focus();
    }

    function resetAsset(advance = false) {
        patch({
            ...newInitialValuation(),
            assetName: '',
            category: categories[0]?.key ?? 'stocks',
            valuationFrequency: 'monthly',
            editingAssetId: '',
            pendingAssetId: '',
            ...(advance ? { step: 'review' } : {}),
        });
        setError('');
    }

    function saveAsset(advance = false) {
        if (advance && assets.length && !incompleteAsset) {
            navigate('review');
            return;
        }
        if (!draft.assetName.trim() || !owner || !selectedCategory) {
            setError('Enter an asset name and choose its owner and category.');
            return;
        }
        if (canEditValuation && editingAsset?.valueHistory.length && !snapshot) {
            setError('Enter a valid value to update the existing valuation.');
            return;
        }
        if (canEditValuation && hasValuationInput && !snapshot) {
            setError('Enter a valid valuation or leave the valuation fields empty.');
            return;
        }
        void perform(async () => {
            const details = {
                name: draft.assetName.trim(),
                category: selectedCategory.key,
                ownerId: owner.id,
                valuationFrequency: draft.valuationFrequency,
            };
            let savedAsset = editingAsset;
            if (!savedAsset) {
                const id = draft.pendingAssetId || newUuid();
                storeProgress({ ...draft, pendingAssetId: id });
                patch({ pendingAssetId: id });
                savedAsset = await addAsset({
                    ...details,
                    id,
                    purchaseDate: snapshot ? draft.date : newInitialValuation().date,
                    purchaseAmount: 0,
                    currentValue: 0,
                    ...(snapshot ? { initialValuation: snapshot } : {}),
                });
                if (!savedAsset) throw new Error();
            }
            // A retry can recover a previously committed asset. Reconcile its actual
            // saved data with the current form before treating the operation as complete.
            if (
                savedAsset.name !== details.name ||
                savedAsset.category !== details.category ||
                savedAsset.ownerId !== details.ownerId ||
                (savedAsset.valuationFrequency ?? 'monthly') !== details.valuationFrequency
            ) {
                if (!(await updateAsset(savedAsset.id, details))) throw new Error();
            }
            if (!snapshot && canEditValuation && savedAsset.valueHistory.length) {
                patch({ editingAssetId: savedAsset.id, pendingAssetId: '' });
                setError(
                    'This asset already has a valuation. Enter a value to update it, or cancel the edit.'
                );
                return;
            }
            if (snapshot && !savedAsset.valueHistory.length) {
                try {
                    await handleSubmitSnapshot(savedAsset.id, {
                        ...snapshot,
                        requestId: savedAsset.id,
                    });
                } catch (error) {
                    // A lost response may have committed the valuation. Refresh before retrying.
                    await refreshAssets();
                    throw error;
                }
            } else if (snapshot && savedAsset.valueHistory.length === 1) {
                const entry = savedAsset.valueHistory[0];
                const editable =
                    entry.id !== undefined &&
                    (entry.flowKind === 'opening' || entry.flowKind === 'external');
                const changed =
                    entry.value !== snapshot.value ||
                    entry.date.slice(0, 10) !== snapshot.date.slice(0, 10) ||
                    entry.flowKind !== snapshot.flowKind ||
                    (entry.investmentChange ?? 0) !== snapshot.investmentChange ||
                    (entry.openingCapital ?? null) !== (snapshot.openingCapital ?? null);
                if (editable && changed) {
                    await handleUpdateSnapshot(entry.id!, {
                        ...snapshot,
                        openingCapital: snapshot.openingCapital ?? null,
                        notes: entry.notes ?? '',
                    });
                }
            }
            resetAsset(advance);
            toast.dismiss();
            if (!advance) focusAfterSave.current = 'asset';
        }, 'Could not save your asset. Try again.');
    }

    function requestPersonRemoval(person: Person) {
        if (assets.some(asset => asset.ownerId === person.id)) {
            setError(`Move or remove ${person.name}'s assets before removing this person.`);
            return;
        }
        setConfirmRemove(person);
    }

    function removeConfirmed() {
        if (!confirmRemove) return;
        void perform(async () => {
            if ('ownerId' in confirmRemove) {
                if (!(await deleteAsset(confirmRemove.id))) throw new Error();
                if (
                    draft.editingAssetId === confirmRemove.id ||
                    draft.pendingAssetId === confirmRemove.id
                )
                    resetAsset();
            } else {
                if (
                    assets.some(asset => asset.ownerId === confirmRemove.id) ||
                    !(await deletePerson(confirmRemove.id))
                )
                    throw new Error();
                if (
                    draft.editingPersonId === confirmRemove.id ||
                    draft.pendingPersonId === confirmRemove.id
                )
                    patch({ editingPersonId: '', pendingPersonId: '', personName: '' });
            }
            setConfirmRemove(null);
            toast.dismiss();
        }, 'Could not remove this item. Try again.');
    }

    async function finish() {
        if (!persons.length || !assets.length) return;
        await perform(async () => {
            await onComplete();
            localStorage.removeItem(progressKey);
            onClose();
            toast.success('Your portfolio is ready.');
        }, 'Could not finish setup. Try again.');
    }

    const back = (
        <button
            type="button"
            className="btn-secondary"
            disabled={submitting}
            onClick={() => navigate(steps[stepNumber - 2])}
            data-testid="onboarding-back"
        >
            Back
        </button>
    );

    return (
        <dialog
            ref={dialog}
            className={styles.dialog}
            aria-labelledby="onboarding-title"
            data-testid="onboarding-wizard"
            onCancel={event => {
                event.preventDefault();
                if (!submitting) onClose();
            }}
        >
            <div className={styles.wizardHeader}>
                <div className={styles.brand}>
                    <img src="/logo.svg" alt="" /> FukuFlow
                </div>
                <button
                    type="button"
                    className={styles.textButton}
                    disabled={submitting}
                    onClick={onClose}
                    data-testid="onboarding-close"
                >
                    Save and exit
                </button>
            </div>
            <ol className={styles.progress} aria-label="Setup progress">
                {steps.map((step, index) => (
                    <li
                        key={step}
                        aria-current={step === draft.step ? 'step' : undefined}
                        className={index < stepNumber ? styles.activeStep : undefined}
                    >
                        <span>
                            {index < stepNumber - 1 ? <Icon name="check" size={15} /> : index + 1}
                        </span>
                        {['Portfolio', 'People', 'Assets', 'Review'][index]}
                    </li>
                ))}
            </ol>
            <div
                ref={grid}
                className={`${styles.wizardGrid} ${draft.step === 'review' ? styles.reviewGrid : ''}`}
            >
                <div className={styles.wizardContent}>
                    <h1 id="onboarding-title" ref={heading} tabIndex={-1}>
                        {titles[draft.step]}
                    </h1>
                    {draft.step === 'preferences' && (
                        <div className={styles.wizardForm}>
                            <p>Choose the currency for your Total Worth and how FukuFlow looks.</p>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-currency">
                                    Portfolio currency
                                </label>
                                <select
                                    id="onboarding-currency"
                                    className="form-select"
                                    value={currency}
                                    disabled={submitting}
                                    onChange={event => {
                                        const next = event.target.value;
                                        savePreference(() => setCurrency(next), 'currency');
                                    }}
                                    data-testid="onboarding-currency-select"
                                >
                                    {CURRENCY_OPTIONS.map(option => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-theme">
                                    Appearance
                                </label>
                                <select
                                    id="onboarding-theme"
                                    className="form-select"
                                    value={theme}
                                    disabled={submitting}
                                    onChange={event => {
                                        const next = event.target.value as typeof theme;
                                        savePreference(() => setTheme(next), 'theme');
                                    }}
                                    data-testid="onboarding-theme-select"
                                >
                                    {THEME_OPTIONS.map(option => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    )}
                    {draft.step === 'people' && (
                        <div className={styles.wizardForm}>
                            <p>Add yourself and anyone whose assets you want to track.</p>
                            <ul className={styles.peopleList}>
                                {persons.map(person => (
                                    <li key={person.id}>
                                        <span className={styles.initials} aria-hidden="true">
                                            {initials(person.name)}
                                        </span>
                                        <strong>{person.name}</strong>
                                        <button
                                            type="button"
                                            className={styles.textButton}
                                            disabled={submitting}
                                            onClick={() => editPerson(person)}
                                            aria-label={`Edit ${person.name}`}
                                        >
                                            Edit
                                        </button>
                                        <button
                                            type="button"
                                            className={styles.removeButton}
                                            disabled={submitting}
                                            onClick={() => requestPersonRemoval(person)}
                                            aria-label={`Remove ${person.name}`}
                                        >
                                            <Icon name="close" size={16} />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <form
                                className={styles.wizardForm}
                                onSubmit={event => {
                                    event.preventDefault();
                                    savePerson();
                                }}
                            >
                                <div className="form-group">
                                    <label className="form-label" htmlFor="onboarding-owner">
                                        {draft.editingPersonId ? 'Edit name' : 'Person name'}
                                    </label>
                                    <input
                                        ref={personNameInput}
                                        id="onboarding-owner"
                                        className="form-input"
                                        value={draft.personName}
                                        disabled={submitting}
                                        onChange={event =>
                                            patch({ personName: event.target.value })
                                        }
                                        placeholder="e.g. Alex"
                                        data-testid="onboarding-person-input"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    className="btn-secondary"
                                    disabled={submitting || !draft.personName.trim()}
                                    data-testid="onboarding-add-person"
                                >
                                    {draft.editingPersonId ? 'Save name' : '+ Add person'}
                                </button>
                                {(draft.editingPersonId ||
                                    (persons.length > 0 && draft.personName.trim())) &&
                                    !draft.pendingPersonId && (
                                        <button
                                            type="button"
                                            className={styles.textButton}
                                            disabled={submitting}
                                            onClick={() =>
                                                patch({ personName: '', editingPersonId: '' })
                                            }
                                        >
                                            {draft.editingPersonId ? 'Cancel edit' : 'Clear name'}
                                        </button>
                                    )}
                            </form>
                        </div>
                    )}
                    {draft.step === 'asset' && (
                        <form
                            id="onboarding-asset-form"
                            className={`${styles.wizardForm} ${styles.assetForm}`}
                            noValidate
                            onSubmit={event => {
                                event.preventDefault();
                                saveAsset();
                            }}
                        >
                            <p>
                                {editingAsset
                                    ? `Edit ${editingAsset.name}.`
                                    : 'Add each asset and its first valuation if you know it.'}
                            </p>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-asset-owner">
                                    Owner
                                </label>
                                <select
                                    id="onboarding-asset-owner"
                                    className="form-select"
                                    value={owner?.id ?? ''}
                                    disabled={submitting}
                                    onChange={event => patch({ ownerId: event.target.value })}
                                    data-testid="onboarding-asset-owner-select"
                                >
                                    {persons.map(person => (
                                        <option key={person.id} value={person.id}>
                                            {person.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-asset-name">
                                    Asset name
                                </label>
                                <input
                                    ref={assetNameInput}
                                    id="onboarding-asset-name"
                                    className="form-input"
                                    value={draft.assetName}
                                    disabled={submitting}
                                    onChange={event => patch({ assetName: event.target.value })}
                                    placeholder="e.g. Global ETF"
                                    data-testid="onboarding-asset-name-input"
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-category">
                                    Category
                                </label>
                                <select
                                    id="onboarding-category"
                                    className="form-select"
                                    value={selectedCategory?.key ?? ''}
                                    disabled={submitting}
                                    onChange={event => patch({ category: event.target.value })}
                                >
                                    {categories.map(category => (
                                        <option key={category.key} value={category.key}>
                                            {category.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {canEditValuation && (
                                <div className={styles.valuationSection}>
                                    <h2>
                                        First valuation <small>Optional</small>
                                    </h2>
                                    <InitialValuationFields
                                        draft={draft}
                                        onChange={patch}
                                        prefix="onboarding"
                                        disabled={submitting}
                                        optional
                                    />
                                    <small className="form-hint">
                                        Leave the value and capital empty to record a valuation
                                        later.
                                    </small>
                                    {snapshot && lifetimeReturn !== null && (
                                        <small
                                            data-testid="onboarding-profit-preview"
                                            className={
                                                lifetimeReturn >= 0 ? styles.gain : styles.loss
                                            }
                                        >
                                            Gain/Loss {lifetimeReturn >= 0 ? '+' : ''}
                                            {lifetimeReturn.toFixed(2)}%
                                        </small>
                                    )}
                                </div>
                            )}
                            <details className={styles.options}>
                                <summary>Valuation schedule</summary>
                                <ValuationFrequencyField
                                    value={draft.valuationFrequency}
                                    disabled={submitting}
                                    onChange={valuationFrequency => patch({ valuationFrequency })}
                                />
                            </details>
                            {incompleteAsset && !draft.pendingAssetId && (
                                <button
                                    type="button"
                                    className={styles.textButton}
                                    disabled={submitting}
                                    onClick={() => resetAsset()}
                                >
                                    {draft.editingAssetId ? 'Cancel edit' : 'Clear form'}
                                </button>
                            )}
                        </form>
                    )}
                    {draft.step === 'review' && (
                        <div className={styles.wizardForm}>
                            <p>
                                Review the people and assets you added. You can make changes here or
                                finish setup and start tracking your portfolio.
                            </p>
                            <div className={styles.reviewActions}>
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    disabled={submitting}
                                    onClick={() => navigate('people')}
                                >
                                    Manage people
                                </button>
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    disabled={submitting}
                                    onClick={() => navigate('asset')}
                                >
                                    Add another asset
                                </button>
                            </div>
                        </div>
                    )}
                </div>
                <PortfolioPreview
                    key={draft.step}
                    persons={persons}
                    assets={assets}
                    currency={currency}
                    busy={submitting}
                    review={draft.step === 'review'}
                    onEditPerson={draft.step === 'review' ? editPerson : undefined}
                    onEditAsset={
                        draft.step === 'asset' || draft.step === 'review' ? editAsset : undefined
                    }
                    onDeleteAsset={
                        draft.step === 'asset' || draft.step === 'review'
                            ? setConfirmRemove
                            : undefined
                    }
                />
            </div>
            {confirmRemove && (
                <div
                    ref={removalMessage}
                    tabIndex={-1}
                    className={styles.confirmRemoval}
                    role="alert"
                >
                    <strong>Remove {confirmRemove.name}?</strong>
                    <p>
                        {'ownerId' in confirmRemove
                            ? 'This removes the asset and all its valuations.'
                            : 'This removes the person from your portfolio.'}
                    </p>
                    <button
                        type="button"
                        className="btn-secondary"
                        disabled={submitting}
                        onClick={() => setConfirmRemove(null)}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="btn-danger"
                        disabled={submitting}
                        onClick={removeConfirmed}
                    >
                        Remove
                    </button>
                </div>
            )}
            {error && (
                <p ref={errorMessage} tabIndex={-1} className={styles.wizardError} role="alert">
                    {error}
                </p>
            )}
            <footer
                className={`${styles.wizardFooter} ${draft.step === 'asset' ? styles.assetFooter : ''}`}
            >
                {draft.step === 'preferences' ? (
                    <button
                        type="button"
                        className="btn-secondary"
                        disabled={submitting}
                        onClick={onClose}
                        data-testid="onboarding-skip"
                    >
                        Explore first
                    </button>
                ) : (
                    back
                )}
                {draft.step === 'preferences' && (
                    <button
                        type="button"
                        className="btn-primary"
                        disabled={submitting}
                        onClick={() => navigate('people')}
                        data-testid="onboarding-preferences-submit"
                    >
                        Continue
                    </button>
                )}
                {draft.step === 'people' && (
                    <button
                        type="button"
                        className="btn-primary"
                        disabled={submitting || (!persons.length && !draft.personName.trim())}
                        onClick={() => savePerson(true)}
                        data-testid="onboarding-person-submit"
                    >
                        {submitting ? 'Saving…' : 'Continue'}
                    </button>
                )}
                {draft.step === 'asset' && (
                    <button
                        type="submit"
                        form="onboarding-asset-form"
                        className={`btn-secondary ${styles.addAssetAction}`}
                        disabled={submitting || !draft.assetName.trim() || !owner}
                        data-testid="onboarding-asset-submit"
                    >
                        {editingAsset ? 'Save changes' : '+ Add asset'}
                    </button>
                )}
                {draft.step === 'asset' && (
                    <button
                        type="button"
                        className="btn-primary"
                        disabled={submitting || (!assets.length && !draft.assetName.trim())}
                        onClick={() => saveAsset(true)}
                        data-testid="onboarding-review-submit"
                    >
                        {submitting
                            ? 'Saving…'
                            : incompleteAsset
                              ? 'Save and review'
                              : 'Review portfolio'}
                    </button>
                )}
                {draft.step === 'review' && (
                    <button
                        type="button"
                        className="btn-primary"
                        disabled={submitting || !assets.length || !persons.length}
                        onClick={() => void finish()}
                        data-testid="onboarding-finish"
                    >
                        Finish setup
                    </button>
                )}
            </footer>
        </dialog>
    );
}
