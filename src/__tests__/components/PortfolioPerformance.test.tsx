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

function renderPortfolio(history: ValueEntry[], hidden = false) {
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
        purchaseDate: '2025-05-31',
        valueHistory: history,
    };
    render(
        <PrivacyProvider>
            <PortfolioPerformanceProvider
                assets={[asset]}
                window={{
                    assetsFollowGeneral: true,
                    timeRange: 'Custom',
                    customStartDate: '2025-06-01',
                    customEndDate: '2025-06-30',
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

    it('keeps an absolute gain when the rate is unavailable, also on the Performance tooltip', async () => {
        renderPortfolio([
            opening,
            { date: '2025-06-01', value: 0, investmentChange: -150, flowKind: 'external' },
        ]);
        const chart = screen.getByTestId('total-worth-chart');
        expect(within(chart).getByText('+$50')).toBeInTheDocument();
        expect(
            within(chart).getByText(/Weighted capital is non-positive/, { selector: 'p' })
        ).toBeInTheDocument();
        await userEvent.click(within(chart).getByRole('button', { name: 'Performance' }));
        expect(within(chart).getByTestId('plot-last')).toHaveTextContent('null');
        expect(within(chart).getByTestId('plot-tooltip')).toHaveTextContent(
            'Period Gain/Loss: +$50 (—)'
        );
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
