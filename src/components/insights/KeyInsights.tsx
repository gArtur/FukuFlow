import { useMemo, type ReactNode } from 'react';
import {
    hasCompleteValuations,
    isComparableReport,
    rankAssets,
    shiftPeriod,
    type Report,
} from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import styles from './KeyInsights.module.css';

interface Props {
    report: Report;
    reportFor: (period: string) => Report;
    limit: number;
}

function historyBefore(report: Report, reportFor: Props['reportFor']) {
    const history: Report[] = [];
    if (!isComparableReport(report)) return history;
    let period = report.period;
    for (;;) {
        const previous = shiftPeriod(period, -1, report.unit);
        if (previous >= period) return history;
        period = previous;
        const prior = reportFor(period);
        if (!prior.closingStatus.expected) return history;
        // An inception period with no opening exposure has no comparable return.
        if (prior.openingStatus.expected === 0 && prior.periodReturn === null) return history;
        history.push(prior);
        if (!isComparableReport(prior)) return history;
    }
}

function observations(
    report: Report,
    history: Report[],
    money: (n: number) => string
): ReactNode[] {
    if (!report.assets.length) return ['Add a Snapshot to start tracking this period.'];
    if (!report.measured)
        return ['No new valuations in this period. Using values from the latest Snapshots.'];
    if (report.opening === null || report.result === null || report.change === null)
        return ['Add an opening valuation to calculate gains and returns.'];
    const notes: ReactNode[] = [];
    const { change, result, net, periodReturn, closing, assets } = report;
    const unit = report.unit.toLowerCase();
    const complete = isComparableReport(report) && history.every(isComparableReport);
    const partial =
        report.ongoing ||
        !hasCompleteValuations(report) ||
        report.reasons.some(reason => reason === 'estimated-flow' || reason === 'shortened-period');

    if (
        complete &&
        history.length >= 3 &&
        periodReturn !== null &&
        history.every(r => r.periodReturn !== null && r.periodReturn < periodReturn)
    ) {
        const adjective = { Month: 'monthly', Quarter: 'quarterly', Year: 'annual' }[report.unit];
        notes.push(
            <>
                Highest {adjective} return on record at <strong>{periodReturn.toFixed(2)}%</strong>.
            </>
        );
    }
    const milestone = Math.floor(closing / 50000) * 50000;
    if (
        complete &&
        milestone > report.opening &&
        history.every(r => r.closing < milestone && r.opening !== null && r.opening < milestone)
    ) {
        notes.push(
            <>
                First close at or above <strong>{money(milestone)}</strong>.
            </>
        );
    }
    if (result > 0 && net !== null && net >= 0 && change > 0) {
        notes.push(
            <>
                <strong>{Math.round((result / change) * 100)}%</strong> of{' '}
                {partial ? 'recorded ' : ''}growth came from investments.
            </>
        );
    } else if (result < 0) {
        notes.push(
            <>
                Investments reduced {partial ? 'recorded ' : ''}Total Worth by{' '}
                <strong>{money(-result)}</strong>.
            </>
        );
    }
    const ranked = rankAssets(assets);
    const top = ranked[0];
    if (
        ranked.length > 1 &&
        top.result !== null &&
        ranked[1].result !== null &&
        top.result > 0 &&
        top.result > ranked[1].result
    ) {
        notes.push(
            <>
                <strong>{top.asset.name}</strong> contributed the most{' '}
                {partial ? 'among recorded assets' : 'to gains'} at{' '}
                <strong>{money(top.result)}</strong>.
            </>
        );
    }

    function streak(key: 'result' | 'net') {
        let count = 0;
        for (const r of [report, ...history]) {
            if (!isComparableReport(r) || r[key] === null || r[key] <= 0) break;
            count++;
        }
        return count;
    }
    const gains = streak('result');
    const contributions = streak('net');
    if (gains >= 3)
        notes.push(
            <>
                Investments gained for{' '}
                <strong>
                    {gains} consecutive {unit}s
                </strong>
                .
            </>
        );
    if (contributions >= 3)
        notes.push(
            <>
                Net contributions were positive for{' '}
                <strong>
                    {contributions} consecutive {unit}s
                </strong>
                .
            </>
        );

    const prior = history.slice(0, 12);
    if (prior.length === 12 && periodReturn !== null && prior.every(isComparableReport)) {
        const difference =
            periodReturn - prior.reduce((sum, r) => sum + (r.periodReturn ?? 0), 0) / 12;
        if (Math.abs(difference) >= 0.005)
            notes.push(
                <>
                    Return was{' '}
                    <strong>
                        {Math.abs(difference).toFixed(2)} percentage points{' '}
                        {difference > 0 ? 'above' : 'below'}
                    </strong>{' '}
                    the previous 12-{unit} average.
                </>
            );
    }
    if (net !== null && result > net && net > 0) {
        notes.push(
            <>
                {partial ? 'Recorded gains' : 'Gains'} exceeded net contributions by{' '}
                <strong>{money(result - net)}</strong>.
            </>
        );
    }
    const largest = assets.find(row => row.closing > closing / 2);
    if (assets.length > 1 && closing > 0 && largest) {
        notes.push(
            <>
                <strong>{largest.asset.name}</strong> accounts for{' '}
                <strong>{Math.round((largest.closing / closing) * 100)}%</strong> of{' '}
                {partial ? 'recorded ' : ''}Total Worth.
            </>
        );
    }
    if (!notes.length)
        notes.push(
            <>
                {partial ? 'Recorded Total Worth' : 'Total Worth'}{' '}
                {change === 0 ? 'was unchanged' : change > 0 ? 'rose' : 'fell'}
                {change !== 0 && (
                    <>
                        {' '}
                        by <strong>{money(Math.abs(change))}</strong>
                    </>
                )}
                .
            </>
        );
    return notes;
}

export default function KeyInsights({ report, reportFor, limit }: Props) {
    const { money } = useReportFormat();
    const history = useMemo(() => historyBefore(report, reportFor), [report, reportFor]);
    const notes = observations(report, history, money);
    return (
        <section className={styles.notes} aria-label="Key Insights">
            <h2>Key Insights</h2>
            {notes.slice(0, Math.min(3, limit)).map((note, i) => (
                <p key={i}>{note}</p>
            ))}
        </section>
    );
}
