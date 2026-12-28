import {
    monthlyRiskCoverageLabel,
    volatilityCoverageLabel,
    type MonthlyRisk,
} from '../utils/performanceRisk';
import styles from './RiskCoverage.module.css';

export default function RiskCoverage({
    risk,
    showVolatilityExplanation = true,
}: {
    risk: MonthlyRisk;
    showVolatilityExplanation?: boolean;
}) {
    return (
        <p className={styles.coverage} data-testid="risk-coverage">
            {monthlyRiskCoverageLabel(risk)}.
            {showVolatilityExplanation && ` ${volatilityCoverageLabel(risk)}.`}
            {risk.partialBoundary && ' Partial months are excluded.'}
            {risk.segments.length > 1 &&
                ' Monthly results are grouped separately after a gap or a complete investment loss.'}
        </p>
    );
}
