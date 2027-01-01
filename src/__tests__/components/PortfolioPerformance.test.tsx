import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PrivacyProvider } from '../../contexts/PrivacyContext';
import { PortfolioPerformanceProvider } from '../../contexts/PortfolioPerformanceContext';
import TotalWorthChart from '../../components/TotalWorthChart';
import MyMovers from '../../components/MyMovers';
import type { Asset, ValueEntry } from '../../types';
import type { ChartData, ChartOptions } from 'chart.js';

vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'USD', theme: 'light', categories: [] }),
}));
vi.mock('react-chartjs-2', () => ({
    Line: (props: {
        role?: string;
        'aria-label'?: string;
        data: ChartData<'line'>;
        options: ChartOptions<'line'>;
    }) => {
        if (!props.role) return <canvas />;
        const index = props.data.datasets[0].data.length - 1;
        const footer = props.options.plugins?.tooltip?.callbacks?.footer;
        const tooltip = footer?.call(
            {} as never,
            [{ dataIndex: index, chart: { width: 800 } }] as never
        );
        return (
            <div role={props.role} aria-label={props['aria-label']}>
                <span data-testid="plot-last">{String(props.data.datasets[0].data[index])}</span>
                <span data-testid="plot-tooltip">{tooltip}</span>
            </div>
        );
    },
}));

function renderPortfolio(
    history: ValueEntry[],
    hidden = false,
    from = '2025-06-01',
    to = '2025-06-30'
) {
    localStorage.setItem('privacyMode', JSON.stringify(hidden));
    const asset: Asset = {
        id: 'a',
        name: 'Cash',
        ownerId: 'owner',
        category: 'cash',
        currentValue: history.at(-1)?.value ?? 0,
        purchaseAmount: history.reduce(
            (sum, point) => sum + (point.investmentChange ?? 0) + (point.openingCapital ?? 0),
            0
        ),
        purchaseDate: history[0]?.date ?? from,
        valueHistory: history,
    };
    render(
        <PrivacyProvider>
            <PortfolioPerformanceProvider
                assets={[asset]}
                window={{
                    assetsFollowGeneral: true,
                    timeRange: 'Custom',
                    customStartDate: from,
                    customEndDate: to,
                }}
            >
                <TotalWorthChart />
                <MyMovers
                    assets={[asset]}
                    persons={[]}
                    onCardClick={vi.fn()}
                    onAddSnapshot={vi.fn()}
                    onAddAsset={vi.fn()}
                />
            </PortfolioPerformanceProvider>
        </PrivacyProvider>
    );
}

const opening = {
    date: '2025-05-31',
    value: 100,
    openingCapital: 100,
    flowKind: 'opening',
} as const;

describe('Dashboard and My Assets financial agreement', () => {
    beforeEach(() => localStorage.clear());

    it('exposes the profitable closing withdrawal in the header, chart endpoint tooltip, card and table', async () => {
        renderPortfolio([
            opening,
            { date: '2025-06-30', value: 0, investmentChange: -120, flowKind: 'external' },
        ]);
        const chart = screen.getByTestId('total-worth-chart');
        expect(within(chart).getByText('+20.00%', { selector: 'dd' })).toBeInTheDocument();
        await userEvent.click(within(chart).getByRole('button', { name: 'Performance' }));
        expect(within(chart).getByTestId('plot-last')).toHaveTextContent('20');
        expect(within(chart).getByTestId('plot-tooltip')).toHaveTextContent(
            'Period Gain/Loss: +$20 (+20.00%)'
        );
        const card = screen.getByTestId('asset-card');
        expect(within(card).getByText('+20.0%')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Table' }));
        expect(within(screen.getByTestId('asset-row')).getByText('+20.0%')).toBeInTheDocument();
    });

    it('shows an estimated selected-period return and chart endpoint when the only observations are on one day', async () => {
        renderPortfolio([
            { id: 1, date: '2025-06-30', value: 24000, openingCapital: 23000, flowKind: 'opening' },
            { id: 2, date: '2025-06-30', value: 24050, investmentChange: 5, flowKind: 'external' },
        ]);
        const chart = screen.getByTestId('total-worth-chart');
        expect(within(chart).getByText('+$45', { selector: 'dd' })).toBeVisible();
        expect(within(chart).getByText('+0.19%', { selector: 'dd' })).toBeVisible();
        expect(within(chart).getByText('Estimated return')).toBeVisible();
        await userEvent.click(within(chart).getByRole('button', { name: 'Performance' }));
        expect(Number(within(chart).getByTestId('plot-last').textContent)).toBeCloseTo(0.1875, 6);
        expect(within(chart).getByTestId('plot-tooltip')).toHaveTextContent(
            'Period Gain/Loss: +$45 (+0.19%)'
        );
        expect(within(chart).getByRole('img')).toHaveAccessibleName(
            /first and last valuations on the same day/i
        );
        expect(screen.getByTestId('asset-card')).toHaveTextContent('+0.2%');
        expect(screen.getByText('1 year required')).toBeVisible();
    });

    it('retains the first-to-last same-day estimate with multiple signed changes and a carried closing date', async () => {
        renderPortfolio([
            { id: 1, date: '2025-06-29', value: 24000, openingCapital: 23000, flowKind: 'opening' },
            { id: 2, date: '2025-06-29', value: 24050, investmentChange: 5, flowKind: 'external' },
            {
                id: 3,
                date: '2025-06-29',
                value: 24100,
                investmentChange: -25,
                flowKind: 'external',
            },
        ]);
        const chart = screen.getByTestId('total-worth-chart');
        expect(within(chart).getByText('+$120', { selector: 'dd' })).toBeVisible();
        expect(within(chart).getByText('+0.50%', { selector: 'dd' })).toBeVisible();
        await userEvent.click(within(chart).getByRole('button', { name: 'Performance' }));
        expect(Number(within(chart).getByTestId('plot-last').textContent)).toBeCloseTo(0.5, 6);
        expect(within(chart).getByRole('img')).toHaveAccessibleName(
            /Using the last recorded valuations/
        );
    });

    it('keeps a monetary same-day gain without a return when the first valuation is zero', () => {
        renderPortfolio([
            { id: 1, date: '2025-06-30', value: 0, openingCapital: 0, flowKind: 'opening' },
            { id: 2, date: '2025-06-30', value: 100, investmentChange: 75, flowKind: 'external' },
        ]);
        const chart = screen.getByTestId('total-worth-chart');
        expect(within(chart).getByText('+$25', { selector: 'dd' })).toBeVisible();
        const result = within(chart).getByText('Period Return', { selector: 'dt' }).parentElement!;
        expect(within(result).getByText('—', { selector: 'dd' })).toBeVisible();
        expect(within(chart).getByRole('img')).toHaveAccessibleName(
            /previous valuation must be positive/i
        );
    });

    it('keeps an absolute gain when the rate is unavailable, also on the Performance tooltip', async () => {
        renderPortfolio([
            opening,
            { date: '2025-06-01', value: 0, investmentChange: -150, flowKind: 'external' },
        ]);
        const chart = screen.getByTestId('total-worth-chart');
        expect(within(chart).getByText('+$50')).toBeInTheDocument();
        expect(
            within(chart).getByText(/There is not enough invested capital to calculate a return/, {
                selector: 'li',
            })
        ).not.toBeVisible();
        await userEvent.click(within(chart).getByRole('button', { name: 'Performance' }));
        expect(within(chart).getByTestId('plot-last')).toHaveTextContent('null');
        expect(within(chart).getByTestId('plot-tooltip')).toHaveTextContent(
            'Period Gain/Loss: +$50 (—)'
        );
        expect(within(chart).getByTestId('plot-tooltip')).not.toHaveTextContent(
            'There is not enough invested capital to calculate a return'
        );
        expect(within(chart).getByTestId('plot-tooltip')).not.toHaveTextContent(
            'Valuations as of Jun 1, 2025'
        );
        expect(within(chart).getByRole('img')).toHaveAccessibleName(/Valuations as of Jun 1, 2025/);
        expect(screen.getByTestId('asset-card')).toHaveTextContent('+$50');
        expect(screen.getByTestId('asset-card')).not.toHaveTextContent('undefined');
    });

    it('retains the percentage in Privacy mode with the amount masked', async () => {
        renderPortfolio(
            [
                opening,
                { date: '2025-06-30', value: 0, investmentChange: -120, flowKind: 'external' },
            ],
            true
        );
        const chart = screen.getByTestId('total-worth-chart');
        await userEvent.click(within(chart).getByRole('button', { name: 'Performance' }));
        expect(within(chart).getByTestId('plot-tooltip')).toHaveTextContent(
            'Period Gain/Loss: +20.00%'
        );
        expect(within(chart).getByTestId('plot-tooltip')).not.toHaveTextContent('$20');
        expect(screen.getByTestId('asset-card')).toHaveTextContent('+20.0%');
        expect(screen.getByTestId('asset-card')).not.toHaveTextContent('$20');
    });
});

describe('Dashboard annualized return and monthly risk', () => {
    beforeEach(() => localStorage.clear());
    const metric = (label: string) =>
        within(screen.getByText(label, { selector: '.chart-metric-label' }).parentElement!);
    const decemberHistory: ValueEntry[] = [
        { date: '2024-12-31', value: 100, openingCapital: 100, flowKind: 'opening' },
        { date: '2025-12-18', value: 125, flowKind: 'external' },
    ];
    it('shows the selected annual estimate on January 1', () => {
        renderPortfolio(decemberHistory, false, '2025-01-02', '2026-01-01');
        expect(metric('Annualized Return').getByText('+25.00%')).toBeVisible();
        expect(metric('Annualized Return').getByText('Estimated')).toBeVisible();
        expect(metric('Annualized Return').queryByText(/Trailing/)).toBeNull();
    });
    it('shows a dated prior-month trailing return once the closing valuation becomes overdue', async () => {
        renderPortfolio(decemberHistory, false, '2025-01-20', '2026-01-19');
        expect(metric('Annualized Return').getByText('+25.00%')).toBeVisible();
        expect(
            metric('Annualized Return').getByText('Trailing 12M · as of 31 Dec 2025')
        ).toBeVisible();
        await userEvent.click(screen.getByRole('button', { name: 'Metric details' }));
        expect(screen.getByText(/Cash · closing · monthly · Overdue valuation/)).toHaveTextContent(
            'valid through 2026-01-18'
        );
    });
    it('does not search further history when the previous month end is also overdue', () => {
        renderPortfolio(decemberHistory, false, '2025-02-02', '2026-02-01');
        expect(metric('Annualized Return').getByText('—')).toBeVisible();
        expect(metric('Annualized Return').getByText('Update overdue valuations')).toBeVisible();
    });
    it.each(['2025-07-01', '2023-12-31'])(
        'falls back to the same trailing annual return when the selected range starts at %s',
        from => {
            renderPortfolio(
                [
                    { date: '2023-10-15', value: 90, openingCapital: 90, flowKind: 'opening' },
                    { date: '2024-12-30', value: 100, flowKind: 'external' },
                    { date: '2025-06-30', value: 110, flowKind: 'external' },
                    { date: '2025-12-31', value: 125, flowKind: 'external' },
                ],
                false,
                from,
                '2025-12-31'
            );
            expect(metric('Annualized Return').getByText('+25.00%')).toBeVisible();
            expect(metric('Annualized Return').getByText('Trailing 12M')).toBeVisible();
        }
    );
    it('explains unavailable annualization and keeps risk methodology behind an information control', async () => {
        renderPortfolio([
            opening,
            { date: '2025-06-30', value: 0, investmentChange: -120, flowKind: 'external' },
        ]);
        expect(metric('Annualized Return').getByText('—')).toBeInTheDocument();
        expect(screen.getByText('1 year required')).toBeVisible();
        expect(metric('Monthly Volatility').getByText('—')).toBeInTheDocument();
        expect(screen.getByTestId('risk-coverage')).not.toBeVisible();
        await userEvent.click(screen.getByRole('button', { name: 'Metric details' }));
        expect(screen.getByTestId('risk-coverage')).toBeVisible();
        expect(screen.getByTestId('risk-coverage')).toHaveTextContent('1 of 1 full months');
    });
    it('shows a complete leap-year annual equivalent and partial observed risk with gaps', () => {
        renderPortfolio(
            [
                { date: '2023-12-31', value: 100, openingCapital: 100, flowKind: 'opening' },
                { date: '2024-01-31', value: 120, flowKind: 'external' },
                { date: '2024-02-29', value: 90, flowKind: 'external' },
                { date: '2024-12-31', value: 125, flowKind: 'external' },
            ],
            false,
            '2024-01-01',
            '2024-12-31'
        );
        expect(metric('Annualized Return').getByText('+25.00%')).toBeInTheDocument();
        expect(metric('Monthly Volatility').getByText('31.8%')).toBeInTheDocument();
        expect(screen.getByTestId('chart-metrics-row')).toHaveTextContent('-25.0%');
        expect(screen.getByTestId('risk-coverage')).toHaveTextContent(
            '2 of 12 full months have enough valuation data'
        );
    });
    it('keeps a flat measured monthly series distinct from missing data', () => {
        renderPortfolio(
            [
                { date: '2024-12-31', value: 100, openingCapital: 100, flowKind: 'opening' },
                { date: '2025-01-31', value: 100, flowKind: 'external' },
                { date: '2025-02-28', value: 100, flowKind: 'external' },
            ],
            false,
            '2025-01-01',
            '2025-02-28'
        );
        expect(metric('Monthly Volatility').getByText('0.0%')).toBeInTheDocument();
        expect(screen.getByTestId('risk-coverage')).toHaveTextContent(
            '2 of 2 full months have enough valuation data'
        );
    });
});
