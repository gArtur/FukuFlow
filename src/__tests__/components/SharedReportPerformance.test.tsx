import { render, screen, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi } from 'vitest';
import Insights from '../../components/insights/Insights';
import AssetHeatmap from '../../components/AssetHeatmap';
import PortfolioHeatmap from '../../components/PortfolioHeatmap';
import type { Asset } from '../../types';

vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({
        currency: 'USD',
        formatAmount: String,
        isLoading: false,
        defaultFilter: 'all',
    }),
}));
vi.mock('../../hooks/useMediaQuery', () => ({
    useIsMobile: () => false,
    useIsTouchDevice: () => false,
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

it('renders the same official June result in Summary, Waterfall, Ranking, Compare, Trends, and both Heatmaps', async () => {
    vi.setSystemTime(new Date(2025, 6, 1, 12));
    const user = userEvent.setup();
    try {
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
