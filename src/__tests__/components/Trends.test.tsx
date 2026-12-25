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
    expect(trends.getByRole('button', { name: '1Y' })).toHaveAttribute('aria-pressed', 'true');
    const months = trends.getAllByRole('button', { name: /No history/ });
    expect(months).toHaveLength(12);
    fireEvent.focus(months[0]);
    expect(trends.getByRole('tooltip')).toHaveTextContent('No history');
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
    fireEvent.click(trends.getByRole('button', { name: 'Flows + Gain/Loss' }));
    expect(trends.getByRole('button', { name: /January 2025.*\+100.*-50/ })).toBeVisible();
    fireEvent.click(trends.getByRole('button', { name: 'One metric' }));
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
    fireEvent.click(trends.getByRole('button', { name: '6M' }));
    fireEvent.click(trends.getByRole('button', { name: 'Table' }));
    const rows = trends.getAllByRole('row');
    expect(rows).toHaveLength(7);
    const sort = trends.getByRole('columnheader', { name: /Period$/ });
    expect(sort).toHaveAttribute('aria-sort', 'descending');
    fireEvent.click(within(sort).getByRole('button'));
    expect(sort).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(within(sort).getByRole('button'));
    fireEvent.click(rows[2]);
    expect(within(rows[2]).getByRole('button', { pressed: true })).toHaveAttribute(
        'aria-pressed',
        'true'
    );
    fireEvent.click(trends.getByRole('button', { name: 'Chart' }));
    expect(trends.getByRole('button', { name: '6M' })).toHaveAttribute('aria-pressed', 'true');
});

it('shows all 24 periods even before the first valuation', () => {
    render(
        <MemoryRouter>
            <Insights assets={[]} persons={[]} />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    fireEvent.click(trends.getByRole('button', { name: '2Y' }));
    expect(trends.getAllByRole('button', { name: /No history/ })).toHaveLength(24);
});

it('uses the same two-year span for monthly, quarterly and annual trends', () => {
    render(
        <MemoryRouter>
            <Insights assets={[]} persons={[]} />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    fireEvent.click(trends.getByRole('button', { name: '2Y' }));
    expect(trends.getAllByRole('button', { name: /No history/ })).toHaveLength(24);
    fireEvent.click(screen.getByRole('button', { name: 'Quarter', exact: true }));
    expect(trends.getAllByRole('button', { name: /No history/ })).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: 'Year', exact: true }));
    expect(trends.getAllByRole('button', { name: /No history/ })).toHaveLength(2);
    expect(trends.getByRole('button', { name: '6M' })).toBeDisabled();
});
