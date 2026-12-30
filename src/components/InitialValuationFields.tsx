import Select from './Select';
import CurrencyInput from './CurrencyInput';
import { handleNumberInput } from '../utils';
import type { InitialValuationDraft } from '../utils/initialValuation';
import styles from './InitialValuationFields.module.css';

interface Props {
    draft: InitialValuationDraft;
    onChange: (draft: InitialValuationDraft) => void;
    prefix: string;
    disabled?: boolean;
    optional?: boolean;
}

export default function InitialValuationFields({
    draft,
    onChange,
    prefix,
    disabled,
    optional = false,
}: Props) {
    const { value, invested, date, flowKind } = draft;
    return (
        <fieldset className={styles.fields} disabled={disabled} aria-label="First valuation">
            <div className="form-group">
                <label className="form-label" htmlFor={`${prefix}-flow-kind`}>
                    First valuation type
                </label>
                <Select
                    id={`${prefix}-flow-kind`}
                    variant="field"
                    value={flowKind}
                    onChange={event =>
                        onChange({
                            ...draft,
                            flowKind: event.target.value as 'opening' | 'external',
                        })
                    }
                >
                    <option value="opening">Existing holding</option>
                    <option value="external">New funding on this date</option>
                </Select>
            </div>
            <div className="form-group">
                <label className="form-label" htmlFor={`${prefix}-value`}>
                    Current value
                </label>
                <CurrencyInput
                    id={`${prefix}-value`}
                    className="form-input"
                    value={value}
                    onChange={e =>
                        handleNumberInput(e.target.value, value => onChange({ ...draft, value }))
                    }
                    placeholder="0.00"
                    required={!optional}
                    data-testid={`${prefix}-value-input`}
                />
            </div>
            <div className="form-group">
                <label className="form-label" htmlFor={`${prefix}-invested`}>
                    {flowKind === 'opening' ? 'Invested Capital' : 'Investment Change'}
                </label>
                <CurrencyInput
                    id={`${prefix}-invested`}
                    className="form-input"
                    value={invested}
                    onChange={e =>
                        handleNumberInput(e.target.value, invested =>
                            onChange({ ...draft, invested })
                        )
                    }
                    placeholder={
                        flowKind === 'opening' ? 'Unknown if empty' : 'Same as current value'
                    }
                    data-testid={`${prefix}-invested-input`}
                />
                <small className="form-hint">
                    {flowKind === 'opening'
                        ? 'Historical capital may be unknown. It is not a new contribution on the valuation date.'
                        : 'Enter actual funding on the valuation date. Leave empty to use the current value.'}
                </small>
            </div>
            <div className="form-group">
                <label className="form-label" htmlFor={`${prefix}-date`}>
                    Valuation date
                </label>
                <input
                    id={`${prefix}-date`}
                    type="date"
                    className="form-input"
                    value={date}
                    onChange={e => onChange({ ...draft, date: e.target.value })}
                    required={!optional}
                    data-testid={`${prefix}-value-date`}
                />
            </div>
        </fieldset>
    );
}
