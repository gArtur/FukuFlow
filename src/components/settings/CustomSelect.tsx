import { useId } from 'react';
import Select from '../Select';
import styles from './Settings.module.css';

interface CustomSelectProps {
    label: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (val: string) => void;
    testId?: string;
}

export default function CustomSelect({
    label,
    value,
    options,
    onChange,
    testId,
}: CustomSelectProps) {
    const id = useId();
    const selected = options.find(option => option.value === value) ?? options[0];

    return (
        <>
            <label className={styles.settingsLabel} htmlFor={id}>
                {label}
            </label>
            <Select
                id={id}
                variant="field"
                value={selected?.value ?? ''}
                onChange={event => onChange(event.target.value)}
                data-testid={testId}
            >
                {options.map(option => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </Select>
        </>
    );
}
