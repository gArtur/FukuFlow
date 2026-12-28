import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi, afterEach } from 'vitest';
import Insights from '../../components/insights/Insights';

vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'USD', defaultFilter: 'all', formatAmount: String }),
}));

afterEach(() => vi.useRealTimers());

it('anchors the new unit to the last completed reporting period', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 7, 15));
    render(
        <MemoryRouter>
            <Insights assets={[]} persons={[]} />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    expect(screen.getByLabelText('Period')).toHaveValue('2025-07');
    fireEvent.click(screen.getByRole('button', { name: 'Quarter', exact: true }));
    expect(screen.getByLabelText('Period')).toHaveValue('2025-04');
    expect(trends.getByRole('button', { name: /Q2 2025.*No history/ })).toHaveAttribute(
        'aria-pressed',
        'true'
    );
    expect(trends.queryByRole('button', { name: /Q3 2025.*No history/ })).not.toBeInTheDocument();
    expect(trends.getByRole('button', { name: /Q3 2024.*No history/ })).toBeVisible();
});

it('keeps the custom range, report selection and navigation aligned across units', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 7, 15));
    render(
        <MemoryRouter>
            <Insights assets={[]} persons={[]} />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    const custom = trends.getByRole('button', { name: 'Custom' });
    fireEvent.click(custom);
    const dialog = within(screen.getByRole('dialog', { name: 'Custom date range' }));
    fireEvent.change(dialog.getByLabelText('From'), { target: { value: '2025-02' } });
    fireEvent.change(dialog.getByLabelText('To'), { target: { value: '2025-05' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Apply range' }));

    const period = screen.getByLabelText('Period');
    const previous = screen.getByRole('button', { name: 'Previous period' });
    const next = screen.getByRole('button', { name: 'Next period' });
    expect(period).toHaveValue('2025-05');
    expect(next).toBeDisabled();
    expect(trends.getAllByRole('button', { name: /No history/ })).toHaveLength(4);
    fireEvent.click(trends.getByRole('button', { name: /February 2025.*No history/ }));
    expect(period).toHaveValue('2025-02');
    expect(previous).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Quarter', exact: true }));
    expect(custom).toHaveAccessibleDescription('Jan 1, 2025 – Jun 30, 2025');
    expect(period).toHaveValue('2025-04');
    expect(trends.getAllByRole('button', { name: /No history/ })).toHaveLength(2);
    fireEvent.click(previous);
    expect(period).toHaveValue('2025-01');
    expect(previous).toBeDisabled();
});

it('uses the selected owner’s Snapshot history for MAX and its preview', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 7, 15));
    render(
        <MemoryRouter>
            <Insights
                assets={[
                    {
                        id: 'old',
                        name: 'Old fund',
                        category: 'etf',
                        ownerId: 'old-owner',
                        purchaseAmount: 100,
                        purchaseDate: '2025-01-01',
                        currentValue: 100,
                        valueHistory: [{ date: '2025-01-31', value: 100 }],
                    },
                    {
                        id: 'recent',
                        name: 'Recent fund',
                        category: 'etf',
                        ownerId: 'recent-owner',
                        purchaseAmount: 50,
                        purchaseDate: '2025-06-01',
                        currentValue: 50,
                        valueHistory: [{ date: '2025-06-30', value: 50 }],
                    },
                ]}
                persons={[
                    { id: 'old-owner', name: 'Old owner' },
                    { id: 'recent-owner', name: 'Recent owner' },
                ]}
            />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    const max = trends.getByRole('button', { name: 'MAX' });
    expect(max).toHaveAccessibleDescription('Jan 1, 2025 – Aug 31, 2025');
    fireEvent.click(screen.getByRole('button', { name: 'Recent owner' }));
    expect(max).toHaveAccessibleDescription('Jun 1, 2025 – Aug 31, 2025');
    fireEvent.click(max);
    expect(trends.queryByRole('button', { name: /January 2025/ })).not.toBeInTheDocument();
    expect(trends.getByRole('button', { name: /June 2025/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(max).toHaveAccessibleDescription('Jan 1, 2025 – Aug 31, 2025');
    expect(trends.getByRole('button', { name: /January 2025/ })).toBeVisible();
});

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
    const january = trends.getByRole('button', { name: /January 2025.*-5\.00%/ });
    expect(january).toBeVisible();
    expect(january).not.toHaveTextContent('*');
    fireEvent.mouseEnter(january);
    expect(trends.getByRole('tooltip')).toHaveTextContent('2024-12-31 – 2025-01-31');
    expect(trends.getByRole('tooltip')).toHaveTextContent('Period Return');
    expect(trends.getByRole('tooltip')).not.toHaveTextContent(
        'Some opening balances or investment changes are estimated'
    );
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: '2025-03' } });
    const march = trends.getByRole('button', { name: /March 2025.*No Snapshot/ });
    expect(march).toBeVisible();
    fireEvent.mouseEnter(march);
    expect(trends.getByRole('tooltip')).toHaveTextContent('No new valuation during this period');
    expect(trends.getByRole('button', { name: /February 2025.*0\.00%/ })).toBeVisible();
    fireEvent.click(trends.getByRole('button', { name: 'Table' }));
    expect(trends.getByRole('row', { name: /March 2025/ })).toHaveTextContent('No Snapshot');
    expect(trends.getByRole('row', { name: /February 2025/ })).toHaveTextContent('0.00%');
    expect(trends.getByRole('row', { name: /January 2025/ })).not.toHaveTextContent('*');
    fireEvent.click(trends.getByRole('button', { name: 'Heatmap' }));
    expect(trends.getByText('Sub-period Return')).toBeVisible();
    expect(trends.getByRole('button', { name: /February 2025.*0\.00%/ })).toBeVisible();
    expect(trends.getByRole('button', { name: /January 2025.*-5\.00%/ })).not.toHaveTextContent(
        '*'
    );
    expect(trends.getByRole('button', { name: /March 2025.*—/ })).toBeVisible();
    // Heatmap uses the same weighted period return as the chart and table.
    fireEvent.click(trends.getByRole('button', { name: /January 2025.*-5\.00%/ }));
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

it('keeps the selected report inside the MAX window when history starts this month', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 7, 15));
    render(
        <MemoryRouter>
            <Insights
                assets={[
                    {
                        id: 'older',
                        name: 'Older asset',
                        category: 'cash',
                        ownerId: 'old',
                        purchaseDate: '2025-01-01',
                        purchaseAmount: 100,
                        currentValue: 100,
                        valueHistory: [{ date: '2025-01-31', value: 100 }],
                    },
                    {
                        id: 'recent',
                        name: 'Recent asset',
                        category: 'cash',
                        ownerId: 'new',
                        purchaseDate: '2025-08-01',
                        purchaseAmount: 100,
                        currentValue: 100,
                        valueHistory: [{ date: '2025-08-01', value: 100 }],
                    },
                ]}
                persons={[
                    { id: 'old', name: 'Old owner' },
                    { id: 'new', name: 'New owner' },
                ]}
            />
        </MemoryRouter>
    );
    const trends = within(screen.getByRole('region', { name: 'Trends' }));
    fireEvent.click(trends.getByRole('button', { name: 'MAX' }));
    expect(screen.getByLabelText('Period')).toHaveValue('2025-07');
    fireEvent.click(screen.getByRole('button', { name: 'New owner' }));
    expect(screen.getByLabelText('Period')).toHaveValue('2025-08');
    expect(trends.getByRole('button', { name: /August 2025/ })).toHaveAttribute(
        'aria-pressed',
        'true'
    );
    expect(trends.queryByRole('button', { name: /July 2025/ })).not.toBeInTheDocument();
});
