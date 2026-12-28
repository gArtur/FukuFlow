import { SegmentedControl } from '../ChartControls';
import { useState } from 'react';
import type { Report } from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import shared from './Insights.module.css';
import styles from './Waterfall.module.css';

type Balances = Pick<Report, 'opening' | 'closing' | 'net' | 'result'>;

export default function Waterfall({ report }: { report: Balances }) {
    const { money } = useReportFormat();
    const [zoom, setZoom] = useState(true);
    const { opening, closing, net, result } = report;
    if (opening === null || result === null || net === null)
        return (
            <p>
                {opening === null
                    ? 'Add an opening valuation to calculate this period.'
                    : 'Gain/Loss cannot be calculated from the recorded values.'}{' '}
                Net Investment Changes {money(net, true)} · Closing {money(closing)}
            </p>
        );
    const middle = opening + net;
    const low = Math.min(opening, middle, closing);
    const high = Math.max(opening, middle, closing);
    const padding = (high - low || Math.abs(high) || 1) * 0.25;
    const origin = zoom && low > 0 ? Math.max(0, Math.floor(low - padding)) : 0;
    const min = Math.min(origin, low);
    const span = Math.max(origin, high) - min || 1;
    const position = (value: number) => ((value - min) / span) * 100 + '%';

    const rows = [
        { label: 'Opening', start: origin, end: opening, value: opening, total: true },
        { label: 'Net Investment Changes', start: opening, end: middle, value: net, total: false },
        { label: 'Gain/Loss', start: middle, end: closing, value: result, total: false },
        { label: 'Closing', start: origin, end: closing, value: closing, total: true },
    ];
    return (
        <figure className={styles.figure} aria-label="Total Worth waterfall">
            <figcaption className={shared.row}>
                <small>Scale starts at {money(origin)}</small>
                <SegmentedControl
                    label="Waterfall scale"
                    options={['Zoomed', 'Full']}
                    selected={zoom ? 'Zoomed' : 'Full'}
                    onSelect={v => setZoom(v === 'Zoomed')}
                />
            </figcaption>
            {rows.map(({ label, start, end, value, total }, index) => (
                <div key={label} className={styles.step}>
                    <span>{label}</span>
                    <div
                        className={styles.track}
                        role="img"
                        aria-label={label + ': ' + money(start) + ' → ' + money(end)}
                    >
                        <div
                            className={styles.bar}
                            style={{
                                left: position(Math.min(start, end)),
                                width: (Math.abs(end - start) / span) * 100 + '%',
                                backgroundColor: total
                                    ? 'var(--text-secondary)'
                                    : index === 1
                                      ? 'var(--flow-color)'
                                      : value < 0
                                        ? 'var(--text-loss)'
                                        : 'var(--accent-green)',
                            }}
                        />
                        {index < rows.length - 1 && (
                            <div className={styles.connector} style={{ left: position(end) }} />
                        )}
                    </div>
                    <strong>{money(value, !total)}</strong>
                </div>
            ))}
        </figure>
    );
}
