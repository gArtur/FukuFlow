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
                            { date: '2025-02-28', value: 1050 },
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
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: '2025-03' } });
    expect(trends.getByRole('button', { name: /March 2025.*No Snapshot/ })).toBeVisible();
    expect(trends.getByRole('button', { name: /February 2025.*0\.00%/ })).toBeVisible();
    fireEvent.click(trends.getByRole('button', { name: 'Table' }));
    expect(trends.getByRole('row', { name: /March 2025/ })).toHaveTextContent('No Snapshot');
    expect(trends.getByRole('row', { name: /February 2025/ })).toHaveTextContent('0.00%');
    fireEvent.click(trends.getByRole('button', { name: 'Heatmap' }));
    expect(trends.getByText('Sub-period Return')).toBeVisible();
    expect(trends.getByRole('button', { name: /February 2025.*0\.00%/ })).toBeVisible();
    expect(trends.getByRole('button', { name: /March 2025.*—/ })).toBeVisible();
    fireEvent.click(trends.getByRole('button', { name: /January 2025.*-4\.55%/ }));
    expect(screen.getByLabelText('Period')).toHaveValue('2025-01');
});

it('links the table to the month picker and preserves the selected range', () => {
    render(
        <MemoryRouter>
            <Insights assets={[]} persons={[]} />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    fireEvent.change(trends.getByLabelText('History'), { target: { value: '6' } });
    fireEvent.click(trends.getByRole('button', { name: 'Table' }));
    const rows = trends.getAllByRole('row');
    expect(rows).toHaveLength(7);
    fireEvent.click(rows[2]);
    expect(within(rows[2]).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(trends.getByRole('button', { name: 'Chart' }));
    expect(trends.getByLabelText('History')).toHaveValue('6');
});

it('shows all 24 periods even before the first valuation', () => {
    render(
        <MemoryRouter>
            <Insights assets={[]} persons={[]} />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    fireEvent.change(trends.getByLabelText('History'), { target: { value: '24' } });
    expect(trends.getAllByRole('button', { name: /No history/ })).toHaveLength(24);
});
