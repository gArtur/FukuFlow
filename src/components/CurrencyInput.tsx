import { useSettings } from '../contexts/SettingsContext';
import type { ComponentPropsWithRef } from 'react';
import styles from './SnapshotForm.module.css';

export default function CurrencyInput(props: ComponentPropsWithRef<'input'> & { id: string }) {
    const { currency } = useSettings();
    const symbol = currency === 'PLN' ? 'zł' : currency;
    const unitId = `${props.id}-currency`;
    return (
        <div className={styles.currencyInput}>
            <input
                {...props}
                type="text"
                inputMode="decimal"
                aria-describedby={[props['aria-describedby'], unitId].filter(Boolean).join(' ')}
            />
            <span className={styles.currencyUnit} id={unitId}>
                {symbol}
            </span>
        </div>
    );
}
