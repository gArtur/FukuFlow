import styles from './Insights.module.css';
import { useSettings } from '../../contexts/SettingsContext';
import { usePrivacy } from '../../contexts/PrivacyContext';

export function useReportFormat() {
    const { currency, formatAmount } = useSettings();
    const { isHidden } = usePrivacy();
    function money(n: number | null, signed = false) {
        if (n === null || !Number.isFinite(n)) return '—';
        return isHidden ? '••••' : (signed && n > 0 ? '+' : '') + formatAmount(n);
    }
    function percent(n: number | null) {
        if (n === null || !Number.isFinite(n)) return '—';
        return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
    }
    const tone = (n: number | null) => (!n ? undefined : n > 0 ? styles.positive : styles.negative);
    return { currency, isHidden, money, percent, tone };
}
