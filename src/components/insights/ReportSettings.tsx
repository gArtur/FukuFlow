import Select from '../Select';
import { cx } from '../../utils/cx';
import { useState } from 'react';
import { defaults, savePreferences, type Preferences } from './preferences';
import styles from './Insights.module.css';

interface Props {
    preferences: Preferences;
    update: (changes: Preferences) => void;
    openingOffsets: number[];
}

export default function ReportSettings({ preferences, update, openingOffsets }: Props) {
    const [feedback, setFeedback] = useState<{ message: string; preferences: Preferences }>();
    const { offset, unit, limit } = preferences;

    function save(reset: boolean) {
        try {
            savePreferences(reset ? defaults : preferences);
            if (reset) update(defaults);
            setFeedback({
                message: reset ? 'Defaults restored.' : 'Saved on this device.',
                preferences: reset ? defaults : preferences,
            });
        } catch {
            setFeedback({
                message: 'Unable to save. Check browser storage permissions.',
                preferences,
            });
        }
    }

    return (
        <section className={styles.panel} aria-label="Report settings">
            <div className={styles.row}>
                <label className={styles.row}>
                    Opening period
                    <Select
                        value={offset}
                        onChange={event =>
                            update({ ...preferences, offset: Number(event.target.value) })
                        }
                    >
                        {openingOffsets.map(value => (
                            <option key={value} value={value}>
                                {value === 1
                                    ? 'Last completed'
                                    : value === 0
                                      ? 'Current'
                                      : `${value} ${unit.toLowerCase()}s ago`}
                            </option>
                        ))}
                    </Select>
                </label>
                <label className={styles.row}>
                    Insight limit
                    <Select
                        value={limit}
                        onChange={event =>
                            update({ ...preferences, limit: Number(event.target.value) })
                        }
                    >
                        {[1, 2, 3].map(n => (
                            <option key={n}>{n}</option>
                        ))}
                    </Select>
                </label>
                <div className={cx(styles.push, styles.row)}>
                    <button
                        className={cx(styles.action, 'btn-secondary')}
                        onClick={() => save(true)}
                    >
                        Reset to defaults
                    </button>
                    <button
                        className={cx(styles.action, 'btn-primary')}
                        onClick={() => save(false)}
                    >
                        Save as default
                    </button>
                </div>
            </div>
            <small role="status">
                {feedback?.preferences === preferences
                    ? feedback.message
                    : 'Save report settings for your next visit. Asset selection is kept for this session.'}
            </small>
        </section>
    );
}
