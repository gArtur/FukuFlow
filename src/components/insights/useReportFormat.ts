import { useSettings } from '../../contexts/SettingsContext';
import { usePrivacy } from '../../contexts/PrivacyContext';

export function useReportFormat() {
    const { currency, formatAmount } = useSettings();
    const { isHidden } = usePrivacy();
    function money(n: number, signed = false) {
        return isHidden ? '••••' : (signed && n > 0 ? '+' : '') + formatAmount(n);
    }
    function percent(n: number | null) {
        if (n === null) return '—';
        return isHidden ? '••••' : (n > 0 ? '+' : '') + n.toFixed(2) + '%';
    }
    return { currency, isHidden, money, percent };
}
