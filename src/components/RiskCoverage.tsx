import {
    monthlyRiskMethod,
    monthlyRiskCoverageLabel,
    volatilityCoverageLabel,
    type MonthlyRisk,
} from '../utils/performanceRisk';
import styles from './RiskCoverage.module.css';

export default function RiskCoverage({
    risk,
    showDrawdownExplanation = false,
}: {
    risk: MonthlyRisk;
    showDrawdownExplanation?: boolean;
}) {
    return (
        <p className={styles.coverage} data-testid="risk-coverage">
            {monthlyRiskMethod} · {monthlyRiskCoverageLabel(risk)}. {volatilityCoverageLabel(risk)}.
            {showDrawdownExplanation && ' Drawdown uses monthly observations only.'}
        </p>
    );
}
