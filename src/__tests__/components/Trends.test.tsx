import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi } from 'vitest';
import Insights from '../../components/insights/Insights';

vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'USD', defaultFilter: 'all', formatAmount: String }),
}));

it('selects a month without losing the visible range', () => {
    render(
        <MemoryRouter>
            <Insights assets={[]} persons={[]} />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    expect(trends.getByLabelText('History')).toHaveValue('12');
    const months = trends.getAllByRole('button', { name: /No history/ });
    expect(months).toHaveLength(12);
    fireEvent.click(months[0]);
    expect(months[0]).toHaveAttribute('aria-pressed', 'true');
    expect(months[11]).toBeVisible();
});

it('separates signed flows from results and lets the user inspect returns', () => {
    render(
        <MemoryRouter>
            <Insights
                assets={[
                    {
                        id: 'fund',
                        name: 'Fund',
                        category: 'etf',
                        ownerId: 'owner',
                        purchaseAmount: 1000,
                        purchaseDate: '2024-01-01',
                        currentValue: 1000,
                        valueHistory: [
                            { date: '2024-12-31', value: 1000 },
                            { date: '2025-01-31', value: 1050, investmentChange: 100 },
                        ],
                    },
                ]}
                persons={[]}
            />
        </MemoryRouter>
    );
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: '2025-01' } });
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    expect(trends.getByRole('button', { name: /January 2025.*-50/ })).toBeVisible();
    fireEvent.click(trends.getByRole('button', { name: 'Pair' }));
    expect(trends.getByRole('button', { name: /January 2025.*\+100.*-50/ })).toBeVisible();
    fireEvent.click(trends.getByRole('button', { name: 'Single' }));
    fireEvent.change(trends.getByLabelText('Metric'), { target: { value: 'periodReturn' } });
    expect(trends.getByRole('button', { name: /January 2025.*-4\.55%/ })).toBeVisible();
});
