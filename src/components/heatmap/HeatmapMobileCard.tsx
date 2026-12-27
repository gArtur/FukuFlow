import { cx } from '../../utils/cx';
import { useState, type ReactNode } from 'react';
import type { HeatmapRow, HeatmapCell } from './types';
import { getColorClass, heatmapCoverageLabel } from './heatmapUtils';
import PersonBadge from '../PersonBadge';
import styles from '../PortfolioHeatmap.module.css';

interface HeatmapMobileCardProps {
    row: HeatmapRow;
    total: string;
    renderCell: (row: HeatmapRow, cell: HeatmapCell) => ReactNode;
}

export default function HeatmapMobileCard({ row, total, renderCell }: HeatmapMobileCardProps) {
    const [expanded, setExpanded] = useState(false);
    const portfolio = row.id === 'portfolio-total';
    return (
        <div className={styles.mobileCard}>
            <button
                type="button"
                className={styles.summary}
                aria-label={'View monthly detail for ' + row.name}
                aria-description={total + '. ' + heatmapCoverageLabel(row)}
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
            >
                <span>
                    {row.name}{' '}
                    {!portfolio && <PersonBadge className={styles.badge} name={row.ownerName} />}
                </span>
                <strong
                    title={heatmapCoverageLabel(row)}
                    className={(row.totalChangePercent ?? 0) < 0 ? 'text-red' : 'text-green'}
                >
                    {total}
                </strong>
                <span aria-hidden="true">{expanded ? '−' : '+'}</span>
                <span aria-hidden="true" className={styles.strip}>
                    {row.cells.slice(-12).map(cell => (
                        <i
                            key={cell.month}
                            className={cx(
                                'legend-cell',
                                !cell.hasData
                                    ? styles.missing
                                    : cell.isInception
                                      ? 'inception'
                                      : getColorClass(cell.changePercent)
                            )}
                        />
                    ))}
                </span>
            </button>
            {expanded && (
                <div className={styles.months}>{row.cells.map(cell => renderCell(row, cell))}</div>
            )}
        </div>
    );
}
