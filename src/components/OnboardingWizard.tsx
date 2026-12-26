import { calculateLifetimeGain } from '../utils/performance';
import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { toast } from 'react-hot-toast';
import type { Asset, AssetCategory, ValuationFrequency, Person } from '../types';
import { useSettings } from '../contexts/SettingsContext';
import { ApiClient } from '../lib/apiClient';
import { parseValue, handleNumberInput, formatCurrency } from '../utils';
import { CURRENCY_OPTIONS, THEME_OPTIONS } from '../constants/settingsOptions';
import Icon from './Icon';
import ValuationFrequencyField from './ValuationFrequencyField';
import styles from './Onboarding.module.css';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onComplete: () => void | Promise<void>;
    persons: Person[];
    addPerson: (name: string) => Promise<Person | undefined>;
    addAsset: (asset: Omit<Asset, 'id' | 'valueHistory'>) => Promise<Asset | undefined>;
    updateAsset?: (
        id: string,
        updates: Partial<Omit<Asset, 'id' | 'valueHistory'>>
    ) => Promise<boolean | void>;
    assets?: Asset[];
    initialOwnerId?: string;
}

const steps = ['preferences', 'asset', 'value'] as const;
type Step = (typeof steps)[number];
const titles = {
    preferences: 'Set up your portfolio',
    asset: 'Add your first asset',
    value: 'Record its first valuation',
};
const progressKey = 'onboardingProgress';
interface Progress {
    step: Step;
    personName: string;
    createdAsset: Asset | null;
    ownerId: string;
    assetName: string;
    category: AssetCategory;
    valuationFrequency: ValuationFrequency;
    value: string;
    invested: string;
    date: string;
    flowKind: 'opening' | 'external';
}

function loadProgress(): Partial<Progress> {
    try {
        const draft = JSON.parse(localStorage.getItem(progressKey) || '{}') as Partial<Progress>;
        return {
            ...draft,
            step: draft.step && steps.includes(draft.step) ? draft.step : 'preferences',
        };
    } catch {
        return {};
    }
}

export default function OnboardingWizard({
    isOpen,
    onClose,
    onComplete,
    persons,
    addPerson,
    addAsset,
    updateAsset,
    assets,
    initialOwnerId,
}: Props) {
    const { categories, currency, setCurrency, theme, setTheme } = useSettings();
    const [saved] = useState(loadProgress);
    const [step, setStep] = useState<Step>(saved.step ?? 'preferences');
    const [personName, setPersonName] = useState(saved.personName ?? 'Me');
    const [ownerId, setOwnerId] = useState(saved.ownerId || initialOwnerId || '');
    const [assetName, setAssetName] = useState(saved.assetName ?? '');
    const [category, setCategory] = useState<AssetCategory>(
        saved.category ?? categories[0]?.key ?? 'stocks'
    );
    const [valuationFrequency, setValuationFrequency] = useState<ValuationFrequency>(
        saved.valuationFrequency ?? 'monthly'
    );
    const [value, setValue] = useState(saved.value ?? '');
    const [invested, setInvested] = useState(saved.invested ?? '');
    const [flowKind, setFlowKind] = useState<'opening' | 'external'>(
        saved.flowKind === 'external' ? 'external' : 'opening'
    );
    const [date, setDate] = useState(saved.date ?? new Date().toISOString().slice(0, 10));
    const [createdAsset, setCreatedAsset] = useState(saved.createdAsset ?? null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const dialog = useRef<HTMLDialogElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const owner = persons.find(p => p.id === ownerId) ?? persons[0];
    const selectedCategory = categories.find(c => c.key === category) ?? categories[0];
    const currentValue = parseValue(value);
    const hasValidValue = /\d/.test(value) && Number.isFinite(currentValue);
    const investedCapital = invested.trim()
        ? parseValue(invested)
        : flowKind === 'external'
          ? currentValue
          : null;
    const hasValidInvestment =
        (!invested.trim() || (/\d/.test(invested) && Number.isFinite(parseValue(invested)))) &&
        (flowKind === 'opening' || (investedCapital ?? 0) > 0);
    const { lifetimeGain: rawGain, lifetimeReturn: gainPercent } = calculateLifetimeGain(
        currentValue,
        investedCapital ?? 0,
        investedCapital !== null
    );
    const gain = rawGain === null || Math.abs(rawGain) < 0.0001 ? 0 : rawGain;
    const stepNumber = steps.indexOf(step) + 1;

    useLayoutEffect(() => {
        const element = dialog.current;
        if (!isOpen || !element) return;
        const trigger = document.activeElement;
        element.showModal?.();
        heading.current?.focus();
        return () => {
            element.close?.();
            if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
        };
    }, [isOpen]);
    useEffect(() => {
        if (isOpen) heading.current?.focus();
    }, [isOpen, step]);
    useEffect(() => {
        if (!isOpen) return;
        const progress: Progress = {
            step,
            personName,
            createdAsset,
            ownerId,
            assetName,
            category,
            valuationFrequency,
            value,
            invested,
            date,
            flowKind,
        };
        try {
            localStorage.setItem(progressKey, JSON.stringify(progress));
        } catch {
            /* storage unavailable */
        }
    }, [
        isOpen,
        step,
        personName,
        createdAsset,
        ownerId,
        assetName,
        category,
        valuationFrequency,
        value,
        invested,
        date,
        flowKind,
    ]);

    if (!isOpen) return null;

    async function savePreference(save: () => Promise<boolean>, field: string) {
        setSubmitting(true);
        setError('');
        try {
            if (!(await save())) setError('Could not save your ' + field + '. Try again.');
        } finally {
            setSubmitting(false);
        }
    }

    async function configure(event: React.FormEvent) {
        event.preventDefault();
        if (submitting) return;
        setError('');
        if (owner) {
            setOwnerId(owner.id);
            setStep('asset');
            return;
        }
        if (!personName.trim()) return;
        setSubmitting(true);
        try {
            const person = await addPerson(personName.trim());
            if (!person) {
                setError('Could not save your owner. Try again.');
                return;
            }
            toast.dismiss();
            setOwnerId(person.id);
            setStep('asset');
        } catch {
            setError('Could not save your owner. Try again.');
        } finally {
            setSubmitting(false);
        }
    }

    async function finish(event: React.FormEvent) {
        event.preventDefault();
        if (submitting || !hasValidValue || !hasValidInvestment || !date) return;
        if (!owner) {
            setStep('preferences');
            return;
        }
        if (!assetName.trim() || !selectedCategory) {
            setStep('asset');
            return;
        }
        setSubmitting(true);
        setError('');
        try {
            const details = {
                name: assetName.trim(),
                category: selectedCategory.key,
                valuationFrequency,
                ownerId: owner.id,
            };
            let asset =
                createdAsset && (!assets || assets.some(a => a.id === createdAsset.id))
                    ? createdAsset
                    : null;
            if (!asset) {
                asset =
                    (await addAsset({
                        ...details,
                        purchaseDate: date,
                        purchaseAmount: 0,
                        currentValue: 0,
                    })) ?? null;
                if (!asset) {
                    setError('Could not create your asset. Try again.');
                    return;
                }
                setCreatedAsset(asset);
                try {
                    localStorage.setItem(
                        progressKey,
                        JSON.stringify({
                            step,
                            personName,
                            createdAsset: asset,
                            ownerId,
                            assetName,
                            category,
                            valuationFrequency,
                            value,
                            invested,
                            date,
                            flowKind,
                        })
                    );
                } catch {
                    /* storage unavailable */
                }
            } else if (updateAsset) {
                if ((await updateAsset(asset.id, details)) === false) {
                    setError('Could not update your asset. Try again.');
                    return;
                }
            }
            await ApiClient.addSnapshot(asset.id, {
                value: currentValue,
                date: new Date(date).toISOString(),
                investmentChange: flowKind === 'external' ? (investedCapital ?? 0) : 0,
                flowKind,
                ...(flowKind === 'opening' ? { openingCapital: investedCapital } : {}),
                requestId: asset.id,
                notes: '',
            });
            toast.dismiss();
            await onComplete();
            localStorage.removeItem(progressKey);
            onClose();
            toast.success('Your first valuation is saved.');
        } catch {
            setError('Could not save your valuation. Try again.');
        } finally {
            setSubmitting(false);
        }
    }

    const back = (
        <button
            type="button"
            className="btn-secondary"
            onClick={() => {
                setError('');
                setStep(steps[stepNumber - 2]);
            }}
            disabled={submitting}
            data-testid="onboarding-back"
        >
            Back
        </button>
    );
    const feedback = error && (
        <p role="alert" className={styles.error}>
            {error}
        </p>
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
                    onClick={onClose}
                    disabled={submitting}
                    data-testid="onboarding-close"
                >
                    Save and exit
                </button>
            </div>
            <ol className={styles.progress} aria-label="Setup progress">
                {steps.map((item, index) => (
                    <li
                        key={item}
                        aria-current={item === step ? 'step' : undefined}
                        className={index < stepNumber ? styles.activeStep : undefined}
                    >
                        <span>
                            {index < stepNumber - 1 ? <Icon name="check" size={15} /> : index + 1}
                        </span>
                        {['Portfolio', 'Asset', 'Valuation'][index]}
                    </li>
                ))}
            </ol>
            <div className={styles.wizardGrid}>
                <div className={styles.wizardContent}>
                    <h1 id="onboarding-title" ref={heading} tabIndex={-1}>
                        {titles[step]}
                    </h1>
                    {step === 'preferences' && (
                        <form onSubmit={configure} className={styles.wizardForm}>
                            <p>Choose your portfolio currency and who owns your first asset.</p>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-currency">
                                    Portfolio currency
                                </label>
                                <select
                                    id="onboarding-currency"
                                    className="form-select"
                                    value={currency}
                                    disabled={submitting}
                                    onChange={e => {
                                        const next = e.target.value;
                                        void savePreference(() => setCurrency(next), 'currency');
                                    }}
                                    data-testid="onboarding-currency-select"
                                >
                                    {CURRENCY_OPTIONS.map(opt => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {owner ? (
                                <div className="form-group">
                                    <label className="form-label" htmlFor="onboarding-owner-select">
                                        Owner
                                    </label>
                                    <select
                                        id="onboarding-owner-select"
                                        className="form-select"
                                        value={owner.id}
                                        onChange={e => setOwnerId(e.target.value)}
                                    >
                                        {persons.map(p => (
                                            <option key={p.id} value={p.id}>
                                                {p.name}
                                            </option>
                                        ))}
                                    </select>
                                    <small className="form-hint">
                                        Manage people anytime in Settings.
                                    </small>
                                </div>
                            ) : (
                                <div className="form-group">
                                    <label className="form-label" htmlFor="onboarding-owner">
                                        Owner name
                                    </label>
                                    <input
                                        id="onboarding-owner"
                                        className="form-input"
                                        value={personName}
                                        onChange={e => setPersonName(e.target.value)}
                                        placeholder="Your name or Me"
                                        required
                                        data-testid="onboarding-person-input"
                                    />
                                    <small className="form-hint">
                                        You can track assets for other people later.
                                    </small>
                                </div>
                            )}
                            <details className={styles.options}>
                                <summary>Appearance</summary>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="onboarding-theme">
                                        Theme
                                    </label>
                                    <select
                                        id="onboarding-theme"
                                        className="form-select"
                                        value={theme}
                                        disabled={submitting}
                                        onChange={e => {
                                            const next = e.target.value as typeof theme;
                                            void savePreference(() => setTheme(next), 'theme');
                                        }}
                                        data-testid="onboarding-theme-select"
                                    >
                                        {THEME_OPTIONS.map(opt => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </details>
                            {feedback}
                            <div className={styles.actions}>
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={onClose}
                                    disabled={submitting}
                                    data-testid="onboarding-skip"
                                >
                                    Explore first
                                </button>
                                <button
                                    type="submit"
                                    className="btn-primary"
                                    disabled={submitting || (!owner && !personName.trim())}
                                    data-testid="onboarding-person-submit"
                                >
                                    {submitting ? 'Saving…' : 'Continue'}
                                </button>
                            </div>
                        </form>
                    )}
                    {step === 'asset' && (
                        <form
                            onSubmit={e => {
                                e.preventDefault();
                                if (assetName.trim()) setStep('value');
                            }}
                            className={styles.wizardForm}
                        >
                            <p>
                                Start with something you already own, such as a savings account, ETF
                                or property.
                            </p>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-asset">
                                    Asset name
                                </label>
                                <input
                                    id="onboarding-asset"
                                    className="form-input"
                                    value={assetName}
                                    onChange={e => setAssetName(e.target.value)}
                                    placeholder="e.g. Global ETF"
                                    required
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
                                    onChange={e => setCategory(e.target.value as AssetCategory)}
                                    data-testid="onboarding-asset-category-select"
                                >
                                    {categories.map(cat => (
                                        <option key={cat.key} value={cat.key}>
                                            {cat.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {persons.length > 1 && (
                                <div className="form-group">
                                    <label className="form-label" htmlFor="onboarding-asset-owner">
                                        Owner
                                    </label>
                                    <select
                                        id="onboarding-asset-owner"
                                        className="form-select"
                                        value={owner?.id ?? ''}
                                        onChange={e => setOwnerId(e.target.value)}
                                        data-testid="onboarding-asset-owner-select"
                                    >
                                        {persons.map(p => (
                                            <option key={p.id} value={p.id}>
                                                {p.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <details className={styles.options}>
                                <summary>Valuation schedule</summary>
                                <ValuationFrequencyField
                                    initial={valuationFrequency}
                                    onChange={setValuationFrequency}
                                />
                                <small className="form-hint">
                                    How often you plan to record its value. Monthly by default.
                                </small>
                            </details>
                            <div className={styles.actions}>
                                {back}
                                <button
                                    type="submit"
                                    className="btn-primary"
                                    disabled={!assetName.trim() || !selectedCategory}
                                    data-testid="onboarding-asset-submit"
                                >
                                    Continue
                                </button>
                            </div>
                        </form>
                    )}
                    {step === 'value' && (
                        <form onSubmit={finish} className={styles.wizardForm}>
                            <p>
                                Enter the first recorded value and how the asset entered your
                                portfolio.
                            </p>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-flow-kind">
                                    First valuation type
                                </label>
                                <select
                                    id="onboarding-flow-kind"
                                    className="form-select"
                                    value={flowKind}
                                    onChange={event =>
                                        setFlowKind(event.target.value as 'opening' | 'external')
                                    }
                                >
                                    <option value="opening">Existing holding</option>
                                    <option value="external">New funding on this date</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-value">
                                    Current value ({currency})
                                </label>
                                <input
                                    id="onboarding-value"
                                    className="form-input"
                                    inputMode="decimal"
                                    value={value}
                                    onChange={e => handleNumberInput(e.target.value, setValue)}
                                    placeholder="0.00"
                                    required
                                    data-testid="onboarding-value-input"
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-invested">
                                    {flowKind === 'opening'
                                        ? 'Invested Capital'
                                        : 'Investment Change'}{' '}
                                    ({currency})
                                </label>
                                <input
                                    id="onboarding-invested"
                                    className="form-input"
                                    inputMode="decimal"
                                    value={invested}
                                    onChange={e => handleNumberInput(e.target.value, setInvested)}
                                    placeholder={
                                        flowKind === 'opening'
                                            ? 'Unknown if empty'
                                            : 'Same as current value'
                                    }
                                    data-testid="onboarding-invested-input"
                                />
                                <small className="form-hint">
                                    {flowKind === 'opening'
                                        ? 'Historical capital may be unknown. It is not a new contribution on the valuation date.'
                                        : 'Enter actual funding on the valuation date. Leave empty to use the current value.'}
                                </small>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="onboarding-date">
                                    Valuation date
                                </label>
                                <input
                                    id="onboarding-date"
                                    type="date"
                                    className="form-input"
                                    value={date}
                                    onChange={e => setDate(e.target.value)}
                                    required
                                    data-testid="onboarding-value-date"
                                />
                            </div>
                            {feedback}
                            <div className={styles.actions}>
                                {back}
                                <button
                                    type="submit"
                                    className="btn-primary"
                                    disabled={
                                        submitting || !hasValidValue || !hasValidInvestment || !date
                                    }
                                    data-testid="onboarding-value-submit"
                                >
                                    {submitting ? 'Saving…' : 'Create portfolio'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
                <aside className={styles.preview} aria-label="Portfolio preview">
                    <span className={styles.previewLabel}>Portfolio preview</span>
                    <div className={styles.previewWorth}>
                        <span>Total Worth</span>
                        <strong>
                            {hasValidValue ? formatCurrency(currentValue, currency, 2) : '—'}
                        </strong>
                    </div>
                    <div className={styles.previewLine}>
                        <span>Invested Capital</span>
                        <strong>
                            {hasValidValue && hasValidInvestment && investedCapital !== null
                                ? formatCurrency(investedCapital, currency, 2)
                                : '—'}
                        </strong>
                    </div>
                    <div className={styles.previewLine}>
                        <span>Gain/Loss</span>
                        <strong
                            className={gain > 0 ? styles.gain : gain < 0 ? styles.loss : undefined}
                            data-testid="onboarding-profit-preview"
                        >
                            {hasValidValue && hasValidInvestment && investedCapital !== null
                                ? (gain > 0 ? '+' : '') +
                                  formatCurrency(gain, currency, 2) +
                                  (gainPercent !== null
                                      ? ' (' +
                                        (gainPercent > 0 ? '+' : '') +
                                        gainPercent.toFixed(2) +
                                        '%)'
                                      : '')
                                : '—'}
                        </strong>
                    </div>
                    <div className={styles.previewAsset}>
                        <Icon name="wallet" size={24} />
                        <div>
                            <strong>{assetName.trim() || 'First asset'}</strong>
                            <span>
                                {owner?.name || personName || 'Owner'} ·{' '}
                                {selectedCategory?.label || 'Category'}
                            </span>
                        </div>
                    </div>
                    <p>
                        Your first valuation is the starting point for tracking changes over time.
                    </p>
                </aside>
            </div>
        </dialog>
    );
}
