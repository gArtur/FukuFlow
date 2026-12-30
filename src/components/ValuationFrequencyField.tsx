import Select from './Select';
import type { ValuationFrequency } from '../types';

interface Props {
    initial?: ValuationFrequency;
    value?: ValuationFrequency;
    disabled?: boolean;
    onChange?: (frequency: ValuationFrequency) => void;
}

export default function ValuationFrequencyField({
    initial = 'monthly',
    value,
    disabled,
    onChange,
}: Props) {
    return (
        <div className="form-group">
            <label className="form-label" htmlFor="valuation-frequency">
                Valuation frequency
            </label>
            <Select
                id="valuation-frequency"
                name="valuationFrequency"
                variant="field"
                defaultValue={value === undefined ? initial : undefined}
                value={value}
                disabled={disabled}
                onChange={event => onChange?.(event.target.value as ValuationFrequency)}
            >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="semiannual">Semiannual</option>
                <option value="annual">Annual</option>
            </Select>
        </div>
    );
}
