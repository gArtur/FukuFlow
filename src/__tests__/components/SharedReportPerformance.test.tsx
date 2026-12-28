import { render, screen, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi } from 'vitest';
import Insights from '../../components/insights/Insights';
import AssetHeatmap from '../../components/AssetHeatmap';
import PortfolioHeatmap from '../../components/PortfolioHeatmap';
import type { Asset } from '../../types';
import type { ChartData, ChartOptions } from 'chart.js';
import { PortfolioPerformanceProvider } from '../../contexts/PortfolioPerformanceContext';
import TotalWorthChart from '../../components/TotalWorthChart';
import MyMovers from '../../components/MyMovers';

vi.mock('../../contexts/PrivacyContext', () => ({
    usePrivacy: () => ({ isHidden: false, formatAmount: String }),
}));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({
        currency: 'USD',
        formatAmount: String,
        isLoading: false,
        defaultFilter: 'all',
        theme: 'dark',
        categories: [],
    }),
}));
vi.mock('../../hooks/useMediaQuery', () => ({
    useIsMobile: () => false,
    useIsTouchDevice: () => false,
}));

vi.mock('react-chartjs-2', () => ({
    Line: (props: { role?: string; data: ChartData<'line'>; options: ChartOptions<'line'> }) => {
        if (!props.role) return <canvas />;
        const index = props.data.datasets[0].data.length - 1;
        const tooltip = props.options.plugins?.tooltip?.callbacks?.footer?.call(
            {} as never,
            [{ dataIndex: index, chart: { width: 800 } }] as never
        );
        return (
            <div role={props.role}>
                <span data-testid="plot-last">{String(props.data.datasets[0].data[index])}</span>
                <span data-testid="plot-tooltip">{tooltip}</span>
            </div>
        );
    },
}));

const asset: Asset = {
    id: 'fund',
    ownerId: 'owner',
    name: 'Official fixture',
    category: 'etf',
    purchaseDate: '2025-05-31',
    purchaseAmount: 118000,
    currentValue: 135000,
    valueHistory: [
        { date: '2025-05-31', value: 100000, flowKind: 'opening', openingCapital: 100000 },
        { date: '2025-06-06', value: 98000, investmentChange: -2000, flowKind: 'external' },
        { date: '2025-06-11', value: 118000, investmentChange: 20000, flowKind: 'external' },
        { date: '2025-06-30', value: 135000, flowKind: 'external' },
    ],
};

it('renders the same official June result across Dashboard, chart tooltip, Cards, Table, all Insights and both Heatmaps', async () => {
    vi.setSystemTime(new Date(2025, 6, 1, 12));
    const user = userEvent.setup();
    try {
        render(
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
        );
        const chart = within(screen.getByTestId('total-worth-chart'));
        expect(chart.getByText('+15.31%', { selector: 'dd' })).toBeVisible();
        expect(chart.getByText('+17000', { selector: 'dd' })).toBeVisible();
        await user.click(chart.getByRole('button', { name: 'Performance' }));
        expect(chart.getByTestId('plot-tooltip')).toHaveTextContent(
            'Period Gain/Loss: +17000 (+15.31%)'
        );
        expect(Number(chart.getByTestId('plot-last').textContent)).toBeCloseTo(15.30612244898, 9);
        expect(screen.getByTestId('asset-card')).toHaveTextContent('+15.3%');
        expect(screen.getByTestId('asset-card')).toHaveTextContent('+17000');
        await user.click(screen.getByRole('button', { name: 'Table' }));
        expect(screen.getByTestId('asset-row')).toHaveTextContent('+15.3%');
        expect(screen.getByTestId('asset-row')).toHaveTextContent('+17000');
        cleanup();
        render(
            <MemoryRouter>
                <Insights assets={[asset]} persons={[]} />
            </MemoryRouter>
        );
        await user.selectOptions(screen.getByLabelText('Period'), '2025-06');
        const summary = within(screen.getByRole('region', { name: 'Summary' }));
        expect(summary.getByText('+15.31%')).toBeVisible();
        expect(summary.getByText('+17000')).toBeVisible();
        await user.click(summary.getByRole('button', { name: 'Waterfall' }));
        expect(summary.getByRole('figure', { name: 'Total Worth waterfall' })).toHaveTextContent(
            '+17000'
        );
        const ranking = within(screen.getByRole('region', { name: 'Performance by Asset' }));
        await user.click(ranking.getByRole('button', { name: '%' }));
        expect(ranking.getByText('+15.31%')).toBeVisible();
        await user.click(summary.getByRole('button', { name: 'Compare' }));
        expect(
            within(screen.getByRole('table', { name: 'Period comparison' })).getByText('+15.31%')
        ).toBeVisible();
        const trends = within(screen.getByRole('region', { name: 'Trends' }));
        await user.click(trends.getByRole('button', { name: 'Heatmap' }));
        expect(trends.getByRole('button', { name: /June 2025.*15.31%/ })).toBeVisible();
        cleanup();
        render(
            <MemoryRouter>
                <PortfolioHeatmap assets={[asset]} persons={[]} />
            </MemoryRouter>
        );
        expect(
            screen.getByRole('button', { name: /TOTAL PORTFOLIO.*June 2025.*15.3%/ })
        ).toBeVisible();
        cleanup();
        render(<AssetHeatmap asset={asset} />);
        expect(screen.getByRole('button', { name: /June 2025.*15.31%/ })).toBeVisible();
    } finally {
        vi.useRealTimers();
    }
});

it('renders identical sample monthly volatility and coverage for the same Dashboard and Portfolio Heatmap measurement', () => {
    vi.setSystemTime(new Date(2024, 2, 31, 12));
    const riskAsset: Asset = {
        ...asset,
        purchaseDate: '2024-01-31',
        currentValue: 90,
        purchaseAmount: 100,
        valueHistory: [
            { date: '2024-01-31', value: 100, flowKind: 'opening', openingCapital: 100 },
            { date: '2024-02-29', value: 120, flowKind: 'external' },
            { date: '2024-03-31', value: 90, flowKind: 'external' },
        ],
    };
    try {
        render(
            <PortfolioPerformanceProvider
                assets={[riskAsset]}
                window={{
                    assetsFollowGeneral: true,
                    timeRange: 'Custom',
                    customStartDate: '2024-02-01',
                    customEndDate: '2024-03-31',
                }}
            >
                <TotalWorthChart />
            </PortfolioPerformanceProvider>
        );
        expect(screen.getByTestId('chart-metrics-row')).toHaveTextContent(
            'Monthly Volatility31.8%'
        );
        expect(screen.getByTestId('risk-coverage')).toHaveTextContent(
            '2 of 2 full months have enough valuation data'
        );
        cleanup();
        render(
            <MemoryRouter>
                <PortfolioHeatmap assets={[riskAsset]} persons={[]} />
            </MemoryRouter>
        );
        expect(document.body).toHaveTextContent('Monthly Volatility31.8%');
        expect(document.body).toHaveTextContent('2 of 2 full months have enough valuation data');
    } finally {
        vi.useRealTimers();
    }
});
