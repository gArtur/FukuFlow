import type { Person } from '../../types';
import type { TimeRange } from '../../types';
import { presets } from '../../utils/dateRange';
import { SegmentedControl } from '../ChartControls';
import { CURRENCY_OPTIONS, THEME_OPTIONS } from '../../constants/settingsOptions';
import CustomSelect from './CustomSelect';
import styles from './Settings.module.css';

interface GeneralSettingsProps {
    currency: string;
    setCurrency: (val: string) => Promise<boolean>;
    theme: 'dark' | 'light' | 'high-contrast';
    setTheme: (val: 'dark' | 'light' | 'high-contrast') => Promise<boolean>;
    showAssetHeatmap: boolean;
    setShowAssetHeatmap: (val: boolean) => Promise<void>;
    assetsFollowGeneral: boolean;
    setAssetsFollowGeneral: (val: boolean) => Promise<void>;
    defaultFilter: string;
    setDefaultFilter: (val: string) => Promise<void>;
    defaultDateRange: TimeRange;
    setDefaultDateRange: (range: TimeRange) => Promise<void>;
    persons: Person[];
    onContinueSetup?: () => void;
}

export default function GeneralSettings({
    currency,
    setCurrency,
    theme,
    setTheme,
    showAssetHeatmap,
    setShowAssetHeatmap,
    assetsFollowGeneral,
    setAssetsFollowGeneral,
    defaultFilter,
    setDefaultFilter,
    defaultDateRange,
    setDefaultDateRange,
    persons,
    onContinueSetup,
}: GeneralSettingsProps) {
    const filterOptions = [
        { value: 'all', label: 'All' },
        ...persons.map(p => ({ value: p.id, label: p.name })),
    ];

    return (
        <section id="general" className={styles.settingsSection}>
            <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>General</h2>
            </div>
            {onContinueSetup && (
                <div className={styles.settingsGroupCard}>
                    <h3 className={styles.groupTitle}>Portfolio setup</h3>
                    <button className="btn-secondary" onClick={onContinueSetup}>
                        Continue setup
                    </button>
                </div>
            )}
            <div className={styles.settingsGroupCard}>
                <h3 className={styles.groupTitle}>Appearance</h3>
                <div className={styles.settingsRow}>
                    <div className={styles.settingsGroup}>
                        <CustomSelect
                            label="Theme"
                            value={theme || 'dark'}
                            options={THEME_OPTIONS}
                            onChange={val => setTheme(val as 'dark' | 'light' | 'high-contrast')}
                            testId="setting-theme"
                        />
                    </div>
                    <div className={styles.settingsGroup}>
                        <CustomSelect
                            label="Currency"
                            value={currency || 'USD'}
                            options={CURRENCY_OPTIONS}
                            onChange={setCurrency}
                            testId="setting-currency"
                        />
                    </div>
                </div>
                <h3 className={styles.groupTitle}>Dashboard defaults</h3>
                <div className={styles.settingsRow}>
                    <div className={styles.settingsGroup}>
                        <CustomSelect
                            label="Owner filter"
                            value={defaultFilter || 'all'}
                            options={filterOptions}
                            onChange={setDefaultFilter}
                            testId="setting-filter"
                        />
                    </div>
                    <div className={styles.settingsGroup}>
                        <span className={styles.settingsLabel}>Default date range</span>
                        <SegmentedControl
                            label="Default date range"
                            options={presets as readonly TimeRange[]}
                            selected={defaultDateRange}
                            onSelect={setDefaultDateRange}
                        />
                        <p className={styles.hint}>
                            Dashboard and asset charts open with this range.
                        </p>
                    </div>
                </div>
                <h3 className={styles.groupTitle}>Asset display</h3>
                <div className={styles.settingsRow}>
                    <DisplaySwitch
                        label="Show asset heatmap"
                        description="Show monthly returns on each asset’s detail page."
                        checked={showAssetHeatmap}
                        onChange={setShowAssetHeatmap}
                    />
                    <DisplaySwitch
                        label="Use Dashboard range for asset returns"
                        description="When off, both asset cards and the table show lifetime results."
                        checked={assetsFollowGeneral}
                        onChange={setAssetsFollowGeneral}
                    />
                </div>
            </div>
        </section>
    );
}

function DisplaySwitch({
    label,
    description,
    checked,
    onChange,
}: {
    label: string;
    description: string;
    checked: boolean;
    onChange: (value: boolean) => void;
}) {
    return (
        <label className={styles.settingsGroup}>
            <span className={styles.checkboxWrapper}>
                <span className={styles.toggleSwitch}>
                    <input
                        type="checkbox"
                        role="switch"
                        aria-label={label}
                        checked={checked}
                        onChange={e => onChange(e.target.checked)}
                    />
                    <span className={styles.toggleSlider} />
                </span>
                {label}
            </span>
            <span className={styles.hint}>{description}</span>
        </label>
    );
}
