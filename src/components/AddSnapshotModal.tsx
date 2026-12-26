import Icon from './Icon';
import { cx } from '../utils/cx';
import styles from './AddSnapshotModal.module.css';
import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import type { Asset, Person, SnapshotInput } from '../types';
import { parseValue, handleNumberInput, formatCurrency as formatCurrencyUtil } from '../utils';
import { useSettings } from '../contexts/SettingsContext';
import PersonBadge from './PersonBadge';
import { usePrivacy } from '../contexts/PrivacyContext';
import { calculatePerformance, performanceReasonLabels } from '../utils/performance';
import { isDateOnly, reportDate } from '../utils/dateUtils';

interface AddSnapshotModalProps {
    isOpen: boolean;
    onClose: () => void;
    asset: Asset | null;
    assets?: Asset[]; // For global mode with investment selection
    persons?: Person[]; // For showing owner names
    onSubmit: (assetId: string, snapshot: SnapshotInput) => void | Promise<void>;
    onTransfer?: (sourceAssetId?: string) => void;
}

// Use settings-aware currency formatting
function useFormatCurrency() {
    const { currency } = useSettings();
    const { isHidden } = usePrivacy();
    return (amount: number, decimals: number = 0) =>
        isHidden ? '••••' : formatCurrencyUtil(amount, currency, decimals);
}

export default function AddSnapshotModal({
    isOpen,
    onClose,
    asset,
    assets,
    persons,
    onSubmit,
    onTransfer,
}: AddSnapshotModalProps) {
    const formatCurrency = useFormatCurrency();
    const [selectedAssetId, setSelectedAssetId] = useState<string>(asset?.id || '');
    // Initial search query based on incoming asset or empty
    const [searchQuery, setSearchQuery] = useState<string>(asset?.name || '');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [highlighted, setHighlighted] = useState(-1);
    const dialog = useRef<HTMLDialogElement>(null);
    const initialField = useRef<HTMLInputElement>(null);
    useLayoutEffect(() => {
        const modal = dialog.current;
        if (!isOpen || !modal) return;
        const trigger = document.activeElement;
        modal.showModal?.();
        initialField.current?.focus();
        return () => {
            modal.close?.();
            if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
        };
    }, [isOpen]);
    useEffect(() => {
        if (showSuggestions && highlighted >= 0)
            document
                .getElementById('snapshot-option-' + highlighted)
                ?.scrollIntoView?.({ block: 'nearest' });
    }, [highlighted, showSuggestions]);

    const [value, setValue] = useState('');
    const [investmentChange, setInvestmentChange] = useState('');
    const [firstKind, setFirstKind] = useState<'opening' | 'external'>('opening');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [notes, setNotes] = useState('');
    const [date, setDate] = useState(() => reportDate());

    // Determine the active asset (either passed directly or selected from dropdown)
    // We name this variable distinct from the state update logic to avoid confusion
    const activeAssetProvidedByState = assets?.find(a => a.id === selectedAssetId) ?? null;

    // Reset form when modal opens or asset prop changes
    useEffect(() => {
        if (isOpen) {
            if (asset) {
                // Form reset on modal open - intentional synchronous state initialization,
                // not a cascading update. React 18 batches these into a single render.
                // eslint-disable-next-line react-hooks/set-state-in-effect
                setSelectedAssetId(asset.id);
                setSearchQuery(asset.name);
            } else {
                setSelectedAssetId('');
                setSearchQuery('');
            }
            setValue('');
            setInvestmentChange('');
            setFirstKind('opening');
            setError('');
            setNotes('');
            setDate(reportDate());
            setHighlighted(-1);
            setShowSuggestions(false);
        }
    }, [isOpen, asset]);

    const activeAsset = asset || activeAssetProvidedByState;
    const lastValue = activeAsset?.currentValue || 0;

    const getOwnerName = (ownerId: string) => {
        return persons?.find(p => p.id === ownerId)?.name || 'Unknown';
    };

    const getAssetDisplayName = (a: Asset) => {
        const ownerName = getOwnerName(a.ownerId);
        const formattedValue = formatCurrency(a.currentValue);
        return `${a.name} (${ownerName}) - ${formattedValue}`;
    };

    // Auto-clear value if the selected asset changes in global mode (activeAsset changes)
    const [prevActiveAssetId, setPrevActiveAssetId] = useState(activeAsset?.id);
    if (activeAsset?.id !== prevActiveAssetId) {
        setPrevActiveAssetId(activeAsset?.id);
        setValue('');
        setFirstKind('opening');
        setInvestmentChange('');
    }

    if (!isOpen) return null;

    // Global mode: need to select an asset first
    const isGlobalMode = !asset && assets && assets.length > 0;

    // Filter assets based on search query (search by name or owner)
    // If the search query matches exactly the selected asset's display name, allow showing all options
    // This happens when user clicks the input after selection - we want to show all options
    // so they can switch, without needing to clear manually.
    const isExactMatch = activeAsset && searchQuery === getAssetDisplayName(activeAsset);

    const filteredAssets =
        isGlobalMode && assets
            ? (isExactMatch
                  ? [...assets]
                  : assets.filter(a => {
                        const ownerName = persons?.find(p => p.id === a.ownerId)?.name || '';
                        const searchLower = searchQuery.toLowerCase();
                        return (
                            a.name.toLowerCase().includes(searchLower) ||
                            ownerName.toLowerCase().includes(searchLower)
                        );
                    })
              ).sort((a, b) => a.name.localeCompare(b.name))
            : [];

    const handleAssetSelect = (selectedAsset: Asset) => {
        setSelectedAssetId(selectedAsset.id);
        setSearchQuery(getAssetDisplayName(selectedAsset));
        setValue('');
        setHighlighted(-1);
        setShowSuggestions(false);
    };

    const currentValueNum = parseValue(value);
    const isFirst = activeAsset?.valueHistory.length === 0;
    const isOpening = isFirst && firstKind === 'opening';
    const investmentChangeNum =
        isFirst && !isOpening && !investmentChange.trim()
            ? currentValueNum
            : parseValue(investmentChange);
    const validFunding = !isFirst || isOpening || investmentChangeNum > 0;

    const snapshot: SnapshotInput = {
        date,
        value: currentValueNum,
        investmentChange: isOpening ? 0 : investmentChangeNum,
        flowKind: isOpening ? 'opening' : 'external',
        ...(isOpening
            ? { openingCapital: investmentChange.trim() ? investmentChangeNum : null }
            : {}),
        notes: notes.trim(),
    };
    const priorDate = activeAsset?.valueHistory
        .map(entry => entry.date.slice(0, 10))
        .filter(day => day < date)
        .sort()
        .at(-1);
    // Compare the closing valuation to the latest earlier known close. A same-day
    // Snapshot is ordered after any already recorded valuations on that date.
    const start = priorDate ? new Date(Date.parse(priorDate) + 86400000) : new Date(date);
    const preview =
        activeAsset && value.trim() && validFunding && isDateOnly(date)
            ? calculatePerformance(
                  [
                      {
                          ...activeAsset,
                          valueHistory: [
                              ...activeAsset.valueHistory,
                              {
                                  ...snapshot,
                                  id:
                                      Math.max(
                                          0,
                                          ...activeAsset.valueHistory.map(entry => entry.id ?? 0)
                                      ) + 1,
                              },
                          ],
                      },
                  ],
                  start,
                  new Date(date)
              )
            : null;
    const marketGain = preview?.calculatedGain ?? null;
    const marketGainPercent = preview?.gainPercent ?? null;
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!value || !activeAsset || !validFunding || saving) return;

        setSaving(true);
        setError('');
        try {
            await onSubmit(activeAsset.id, {
                ...snapshot,
                date: new Date(date).toISOString(),
                ...(isFirst ? { requestId: activeAsset.id } : {}),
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

    return (
        <dialog
            className={cx('modal-overlay', styles.overlay)}
            ref={dialog}
            aria-labelledby="snapshot-heading"
            onCancel={event => {
                event.preventDefault();
                onClose();
            }}
            onClick={onClose}
            data-testid="add-snapshot-modal"
        >
            <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title" id="snapshot-heading">
                        Add Snapshot
                    </h2>
                    <button
                        className="modal-close"
                        title="Close"
                        aria-label="Close modal"
                        onClick={onClose}
                    >
                        <Icon name="close" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="modal-form">
                    {isGlobalMode && (
                        <div className="form-group">
                            <label htmlFor="snapshot-asset">Select Asset</label>
                            <div className="combobox-container">
                                <input
                                    type="text"
                                    id="snapshot-asset"
                                    role="combobox"
                                    aria-expanded={showSuggestions && filteredAssets.length > 0}
                                    aria-autocomplete="list"
                                    aria-controls={
                                        showSuggestions && filteredAssets.length
                                            ? 'snapshot-options'
                                            : undefined
                                    }
                                    aria-activedescendant={
                                        showSuggestions && filteredAssets[highlighted]
                                            ? 'snapshot-option-' + highlighted
                                            : undefined
                                    }
                                    ref={initialField}
                                    onBlur={() => {
                                        setShowSuggestions(false);
                                        setHighlighted(-1);
                                    }}
                                    onKeyDown={event => {
                                        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                                            event.preventDefault();
                                            setShowSuggestions(true);
                                            setHighlighted(
                                                event.key === 'ArrowDown'
                                                    ? Math.min(
                                                          filteredAssets.length - 1,
                                                          highlighted + 1
                                                      )
                                                    : highlighted <= 0
                                                      ? filteredAssets.length - 1
                                                      : highlighted - 1
                                            );
                                        } else if (event.key === 'Enter' && showSuggestions) {
                                            event.preventDefault();
                                            if (filteredAssets[highlighted])
                                                handleAssetSelect(filteredAssets[highlighted]);
                                        } else if (event.key === 'Escape' && showSuggestions) {
                                            event.preventDefault();
                                            setShowSuggestions(false);
                                            setHighlighted(-1);
                                        }
                                    }}
                                    value={searchQuery}
                                    onChange={e => {
                                        setSearchQuery(e.target.value);
                                        setHighlighted(-1);
                                        setShowSuggestions(true);
                                        if (activeAsset) setSelectedAssetId('');
                                    }}
                                    onClick={() => setShowSuggestions(true)}
                                    onFocus={e => {
                                        setShowSuggestions(true);
                                        e.target.select();
                                    }}
                                    placeholder="Type to search assets..."
                                    className="combobox-input"
                                    autoComplete="off"
                                />
                                {showSuggestions && filteredAssets.length > 0 && (
                                    <ul
                                        id="snapshot-options"
                                        role="listbox"
                                        aria-label="Assets"
                                        className="combobox-suggestions"
                                    >
                                        {filteredAssets.map((a, index) => (
                                            <li
                                                key={a.id}
                                                role="option"
                                                aria-selected={a.id === selectedAssetId}
                                                id={'snapshot-option-' + index}
                                                data-highlighted={index === highlighted}
                                                onMouseDown={event => event.preventDefault()}
                                                className={cx(
                                                    'combobox-option',
                                                    a.id === selectedAssetId && 'selected'
                                                )}
                                                onClick={() => handleAssetSelect(a)}
                                            >
                                                <span className="combobox-option-name">
                                                    {a.name}
                                                </span>
                                                <PersonBadge
                                                    name={getOwnerName(a.ownerId)}
                                                    className="combobox-option-owner"
                                                />
                                                <span className="combobox-option-value">
                                                    {formatCurrency(a.currentValue)}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {showSuggestions && searchQuery && filteredAssets.length === 0 && (
                                    <div className="combobox-no-results">No investments found</div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Show info only when not in global mode (asset passed directly) */}
                    {!isGlobalMode && activeAsset && (
                        <div className="snapshot-info">
                            <div className="snapshot-asset-name-row">
                                <div className="snapshot-asset-name">{activeAsset.name}</div>
                                <PersonBadge
                                    name={getOwnerName(activeAsset.ownerId)}
                                    className={cx('snapshot-owner-badge', styles.owner)}
                                />
                            </div>
                            <div className="snapshot-stats-row">
                                <div className="snapshot-stat">
                                    <span className="stat-label">Last value:</span>
                                    <span className="stat-value">{formatCurrency(lastValue)}</span>
                                </div>
                                <div className="snapshot-stat">
                                    <span className="stat-label">Current invested:</span>
                                    <span className="stat-value">
                                        {formatCurrency(activeAsset.purchaseAmount)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="form-group">
                        <label htmlFor="snapshot-date">Date</label>
                        <input
                            id="snapshot-date"
                            type="date"
                            value={date}
                            onChange={e => setDate(e.target.value)}
                            required
                            data-testid="snapshot-date"
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="snapshot-value">Current Value</label>
                        <input
                            id="snapshot-value"
                            type="text"
                            inputMode="decimal"
                            value={value}
                            onChange={e => handleNumberInput(e.target.value, setValue)}
                            placeholder="Enter new value"
                            required
                            // Specific-asset mode (opened via an asset's "+"): focus the value
                            // field so the user can type immediately. In global mode the asset
                            // search field is the entry point, so don't steal focus from it.
                            ref={isGlobalMode ? undefined : initialField}
                            data-testid="snapshot-value"
                        />
                        {preview && (
                            <div
                                className={`value-change-indicator ${marketGain === null || marketGain === 0 ? 'neutral' : marketGain > 0 ? 'positive' : 'negative'}`}
                            >
                                {marketGain === null ? (
                                    'Gain/Loss unavailable'
                                ) : marketGain === 0 ? (
                                    'No Change'
                                ) : (
                                    <>
                                        {marketGain > 0 ? 'Gain: +' : 'Loss: '}
                                        {formatCurrency(marketGain, 2)}
                                    </>
                                )}
                                {' ('}
                                {marketGainPercent === null
                                    ? 'return unavailable'
                                    : `${marketGainPercent >= 0 ? '+' : ''}${marketGainPercent.toFixed(2)}%`}
                                {')'}
                                <small>
                                    Estimated preview · {preview.openingDate} –{' '}
                                    {preview.closingDate}
                                </small>
                                {preview.reasons.map(reason => (
                                    <small key={reason}>{performanceReasonLabels[reason]}</small>
                                ))}
                            </div>
                        )}
                    </div>

                    {isFirst && (
                        <div className="form-group">
                            <label htmlFor="snapshot-first-kind">First valuation type</label>
                            <select
                                id="snapshot-first-kind"
                                className="form-select"
                                value={firstKind}
                                onChange={event =>
                                    setFirstKind(event.target.value as 'opening' | 'external')
                                }
                            >
                                <option value="opening">Existing holding</option>
                                <option value="external">New funding on this date</option>
                            </select>
                        </div>
                    )}

                    <div className="form-group">
                        <label htmlFor="snapshot-investment">
                            {isOpening
                                ? 'Historical Invested Capital'
                                : 'Investment Change (+ add / - withdraw)'}
                        </label>
                        <input
                            id="snapshot-investment"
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
                            placeholder={isOpening ? 'Unknown if empty' : 'e.g., 500 or -200'}
                        />
                        <div className="investment-change-preview">
                            <small className="form-hint">
                                {isOpening
                                    ? 'Enter historical capital if known; no new funding is recorded.'
                                    : isFirst
                                      ? 'Enter actual funding, or leave empty to use the current value.'
                                      : 'Positive = money added, Negative = money withdrawn'}
                            </small>
                            {!isOpening && investmentChangeNum !== 0 && activeAsset && (
                                <div className="new-invested-total">
                                    New total invested:{' '}
                                    <strong>
                                        {formatCurrency(
                                            preview?.currentInvested ??
                                                activeAsset.purchaseAmount + investmentChangeNum
                                        )}
                                    </strong>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="form-group">
                        <label htmlFor="snapshot-notes">Notes (optional)</label>
                        <textarea
                            id="snapshot-notes"
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            placeholder="e.g., Bonus at work, Monthly contribution..."
                            rows={3}
                        />
                    </div>

                    <div className="modal-actions">
                        {onTransfer &&
                            (assets ?? []).filter(a => a.valueHistory.length > 0).length >= 2 &&
                            (!activeAsset || activeAsset.valueHistory.length > 0) && (
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={() => onTransfer(activeAsset?.id)}
                                >
                                    Record transfer
                                </button>
                            )}
                        <button type="button" className="btn-secondary" onClick={onClose}>
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="btn-primary"
                            disabled={!validFunding || saving}
                            data-testid="snapshot-submit"
                        >
                            {saving ? 'Saving…' : 'Save Snapshot'}
                        </button>
                    </div>
                    {error && <p role="alert">{error}</p>}
                </form>
            </div>
        </dialog>
    );
}
