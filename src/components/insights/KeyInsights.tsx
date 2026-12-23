import { useMemo, type ReactNode } from 'react';
import type { Asset } from '../../types';
import { buildReport, shiftPeriod, type Report } from '../../utils/insights';
import { useReportFormat } from './useReportFormat';
import styles from './KeyInsights.module.css';

interface Props {
    report: Report;
    assets: Asset[];
    limit: number;
}

function historyBefore(report: Report, assets: Asset[]) {
    const history: Report[] = [];
    if (report.provisional) return history;
    let period = report.period;
    for (;;) {
        const previous = shiftPeriod(period, -1, report.unit);
        if (previous >= period) return history;
        period = previous;
        const prior = buildReport(assets, period, report.unit);
        if (!prior.closingStatus.expected) return history;
        history.push(prior);
        if (prior.provisional) return history;
    }
}

function observations(
    report: Report,
    history: Report[],
    money: (n: number) => string
): ReactNode[] {
    if (!report.assets.length) return ['Add a Snapshot to start tracking this period.'];
    if (!report.measured && !report.provisional)
        return ['No Snapshot in this period. Balances use the last known valuations.'];
    if (report.provisional) {
        return [
            report.ongoing
                ? 'This period is still in progress. Insights will update after it closes.'
                : 'Add the missing Snapshots to confirm the estimated result.',
        ];
    }
    const notes: ReactNode[] = [];
    const { change, result, net, periodReturn, closing, assets } = report;
    const unit = report.unit.toLowerCase();
    const complete = history.every(r => !r.provisional);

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
        history.every(r => r.closing < milestone && r.opening < milestone)
    ) {
        notes.push(
            <>
                First close at or above <strong>{money(milestone)}</strong>.
            </>
        );
    }
    if (result > 0 && net >= 0) {
        notes.push(
            <>
                <strong>{Math.round((result / change) * 100)}%</strong> of growth came from
                investments.
            </>
        );
    } else if (result < 0) {
        notes.push(
            <>
                Investments reduced Total Worth by <strong>{money(-result)}</strong>.
            </>
        );
    }
    const ranked = [...assets].sort((a, b) => b.result - a.result);
    const top = ranked[0];
    if (ranked.length > 1 && top.result > 0 && top.result > ranked[1].result) {
        notes.push(
            <>
                <strong>{top.asset.name}</strong> contributed the most to gains at{' '}
                <strong>{money(top.result)}</strong>.
            </>
        );
    }

    function streak(key: 'result' | 'net') {
        let count = 0;
        for (const r of [report, ...history]) {
            if (r.provisional || r[key] <= 0) break;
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
    if (
        prior.length === 12 &&
        periodReturn !== null &&
        prior.every(r => !r.provisional && r.periodReturn !== null)
    ) {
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
    if (result > net && net > 0) {
        notes.push(
            <>
                Gains exceeded net contributions by <strong>{money(result - net)}</strong>.
            </>
        );
    }
    const largest = assets.find(row => row.closing > closing / 2);
    if (assets.length > 1 && closing > 0 && largest) {
        notes.push(
            <>
                <strong>{largest.asset.name}</strong> accounts for{' '}
                <strong>{Math.round((largest.closing / closing) * 100)}%</strong> of Total Worth.
            </>
        );
    }
    if (!notes.length)
        notes.push(
            <>
                Total Worth {change === 0 ? 'was unchanged' : change > 0 ? 'rose' : 'fell'}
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

export default function KeyInsights({ report, assets, limit }: Props) {
    const { money, isHidden } = useReportFormat();
    const history = useMemo(
        () => (isHidden ? [] : historyBefore(report, assets)),
        [report, assets, isHidden]
    );
    const notes = isHidden
        ? ['Insights are hidden while Privacy is on.']
        : observations(report, history, money);
    return (
        <section className={styles.notes} aria-label="Key Insights">
            <h2>Key Insights</h2>
            {notes.slice(0, Math.min(3, limit)).map((note, i) => (
                <p key={i}>{note}</p>
            ))}
        </section>
    );
}
