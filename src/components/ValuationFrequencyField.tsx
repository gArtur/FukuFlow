import type { ValuationFrequency } from '../types';

interface Props {
    initial?: ValuationFrequency;
    onChange?: (frequency: ValuationFrequency) => void;
}

export default function ValuationFrequencyField({ initial = 'monthly', onChange }: Props) {
    return (
        <div className="form-group">
            <label className="form-label" htmlFor="valuation-frequency">
                Valuation frequency
            </label>
            <select
                id="valuation-frequency"
                name="valuationFrequency"
                className="form-select"
                defaultValue={initial}
                onChange={event => onChange?.(event.target.value as ValuationFrequency)}
            >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="semiannual">Semiannual</option>
                <option value="annual">Annual</option>
            </select>
        </div>
    );
}
