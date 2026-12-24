import { useState } from 'react';
import styles from './CustomDateRange.module.css';

interface Props {
    start: string;
    end: string;
    onChange: (from: string, to: string) => void;
}

export default function CustomDateRange({ start, end, onChange }: Props) {
    const [from, setFrom] = useState(start);
    const [to, setTo] = useState(end);
    const invalid = from && to && from > to;
    function change(nextFrom: string, nextTo: string) {
        setFrom(nextFrom);
        setTo(nextTo);
        if (nextFrom && nextTo && nextFrom <= nextTo) onChange(nextFrom, nextTo);
    }
    return (
        <div className={styles.range} role="group" aria-label="Custom date range">
            <label>
                From
                <input
                    type="date"
                    id="start-date"
                    value={from}
                    max={to}
                    onChange={e => change(e.target.value, to)}
                />
            </label>
            <label>
                To
                <input
                    type="date"
                    id="end-date"
                    value={to}
                    min={from}
                    onChange={e => change(from, e.target.value)}
                />
            </label>
            {(invalid || !from || !to) && (
                <small role="status">
                    {invalid
                        ? 'End date must be on or after the start date.'
                        : 'Choose both dates to update the chart.'}
                </small>
            )}
        </div>
    );
}
