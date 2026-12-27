import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Insights from '../../components/insights/Insights';
import type { Asset } from '../../types';
vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'PLN', formatAmount: String, defaultFilter: 'all' }),
}));

function asset(name: string, opening: number, closing: number, ownerId = 'one'): Asset {
    return {
        id: name,
        name,
        ownerId,
        category: 'stocks',
        currentValue: closing,
        purchaseAmount: opening,
        purchaseDate: '2024-01-31',
        valueHistory: [
            { date: '2024-01-31', value: opening, investmentChange: opening },
            { date: '2024-02-29', value: closing },
        ],
    };
}

it('ranks signed monetary and percentage results and opens monthly asset history', async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <Insights
                assets={[
                    asset('Loss', 100, 20, 'two'),
                    asset('Small', 10, 15),
                    asset('Flat', 10, 10),
                    asset('Large', 500, 550),
                ]}
                persons={[
                    { id: 'one', name: 'Alex' },
                    { id: 'two', name: 'Sam' },
                ]}
            />
        </MemoryRouter>
    );
    await user.selectOptions(screen.getByLabelText('Period'), '2024-02');
    const region = () => within(screen.getByRole('region', { name: 'Performance by Asset' }));
    const names = () =>
        region()
            .getAllByRole('listitem')
            .map(item =>
                item.textContent?.replace(/Alex|Sam|Estimated|Valued \d{4}-\d{2}-\d{2}/g, '')
            );
    expect(region().getByTitle('Owner: Sam')).toBeVisible();
    expect(names()).toEqual(['Large+50', 'Small+5', 'Flat0', 'Loss-80']);
    await user.click(region().getByRole('button', { name: '%' }));
    expect(names()).toEqual(['Small+50.00%', 'Large+10.00%', 'Flat0.00%', 'Loss-80.00%']);
    await user.click(screen.getByRole('button', { name: 'Alex' }));
    expect(region().queryByTitle('Owner: Alex')).toBeNull();
    expect(names()).toHaveLength(3);
    await user.click(region().getByRole('button', { name: /Small/ }));
    expect(screen.getByRole('link', { name: 'View asset details' })).toHaveAttribute('href');
    expect(screen.getByRole('heading', { name: /Sub-period Return/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Sam' }));
    await user.click(screen.getByRole('button', { name: 'Alex' }));
    expect(screen.queryByRole('region', { name: 'Asset heatmap' })).toBeNull();
});
vi.mock('../../hooks/useMediaQuery', () => ({
    useIsMobile: () => false,
    useIsTouchDevice: () => false,
}));
