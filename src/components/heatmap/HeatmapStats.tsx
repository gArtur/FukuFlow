import { cx } from '../../utils/cx';
import styles from '../PortfolioHeatmap.module.css';
import type { HeatmapRow } from './types';
import { signedValue } from './heatmapUtils';
import {
    monthlyRiskMethod,
    monthlyRiskCoverageLabel,
    volatilityCoverageLabel,
    type MonthlyRisk,
} from '../../utils/performanceRisk';

interface HeatmapStatsProps {
    portfolioRow: HeatmapRow & { risk: MonthlyRisk };
}

export default function HeatmapStats({ portfolioRow }: HeatmapStatsProps) {
    if (!portfolioRow.cells.some(cell => cell.hasData)) return <p>No Snapshots in this range.</p>;
    const { risk, totalChangePercent } = portfolioRow;
    function value(rate: number | null) {
        return rate === null ? '—' : signedValue(rate, 1) + '%';
    }
    function tone(rate: number | null) {
        return rate === null ? undefined : rate < 0 ? 'negative' : 'positive';
    }
    return (
        <>
            <div className={cx('chart-metrics-row', 'heatmap-stats-row', styles.statsRow)}>
                <div className="chart-metric">
                    <span
                        className="chart-metric-label"
                        title="Full-period Modified Dietz estimate"
                    >
                        Total Return
                    </span>
                    <span className={cx('chart-metric-value', tone(totalChangePercent))}>
                        {value(totalChangePercent)}
                    </span>
                </div>
                <div className="chart-metric">
                    <span className="chart-metric-label" title={volatilityCoverageLabel(risk)}>
                        Monthly Volatility
                    </span>
                    <span className="chart-metric-value risk">
                        {risk.volatility === null ? '—' : risk.volatility.toFixed(1) + '%'}
                    </span>
                </div>
                <div className="chart-metric">
                    <span className="chart-metric-label" title="Best comparable monthly return">
                        Best Month
                    </span>
                    <span className={cx('chart-metric-value', tone(risk.bestMonth))}>
                        {value(risk.bestMonth)}
                    </span>
                </div>
                <div className="chart-metric">
                    <span className="chart-metric-label" title="Worst comparable monthly return">
                        Worst Month
                    </span>
                    <span className={cx('chart-metric-value', tone(risk.worstMonth))}>
                        {value(risk.worstMonth)}
                    </span>
                </div>
            </div>
            <p className="chart-risk-coverage">
                {monthlyRiskMethod} · {monthlyRiskCoverageLabel(risk)}.{' '}
                {volatilityCoverageLabel(risk)}.
            </p>
        </>
    );
}
