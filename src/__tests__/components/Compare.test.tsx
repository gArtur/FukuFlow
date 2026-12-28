import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi } from 'vitest';
import Insights from '../../components/insights/Insights';
import type { Asset } from '../../types';

vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'USD', defaultFilter: 'all', formatAmount: String }),
}));

const fund: Asset = {
    id: 'a',
    name: 'A',
    ownerId: 'x',
    category: 'cash',
    currentValue: 0,
    purchaseAmount: 0,
    purchaseDate: '2024-01-01',
    valueHistory: [
        { date: '2024-01-31', value: 100, investmentChange: 100 },
        { date: '2024-02-29', value: 150, investmentChange: 20 },
        { date: '2024-03-31', value: 135 },
    ],
};

it('compares with the previous month, excludes the selected month and handles insufficient history', async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <Insights assets={[fund]} persons={[]} />
        </MemoryRouter>
    );
    const period = screen.getByLabelText('Period');
    await user.selectOptions(period, '2024-03');
    const toggle = screen.getByRole('button', { name: 'Compare' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    const comparison = screen.getByLabelText('Comparison period');
    expect(comparison).toHaveValue('previous');
    expect(
        within(comparison).getByRole('option', { name: 'Previous period (February 2024)' })
    ).toBeVisible();
    expect(screen.getByText('-40.00 pp')).toBeVisible();
    expect(within(comparison).queryByRole('option', { name: 'March 2024' })).toBeNull();
    const table = screen.getByRole('table', { name: 'Period comparison' });
    expect(within(table).getByRole('row', { name: /Gain\/Loss/ })).toHaveTextContent('-15+30');
    expect(within(table).getByRole('row', { name: /Period Return/ })).toHaveTextContent(
        '-10.00%+30.00%'
    );
    await user.selectOptions(comparison, '2024-01');
    expect(comparison).toHaveValue('2024-01');
    await user.selectOptions(comparison, 'previous');
    expect(within(table).getByRole('columnheader', { name: /February 2024/ })).toBeVisible();
    await user.selectOptions(comparison, '2024-01');
    await user.click(toggle);
    await user.click(toggle);
    expect(screen.getByLabelText('Comparison period')).toHaveValue('2024-01');
    await user.selectOptions(period, '2024-02');
    expect(screen.getByLabelText('Comparison period')).toHaveValue('2024-01');
    await user.selectOptions(period, '2024-01');
    expect(screen.getByLabelText('Comparison period')).toHaveValue('previous');
    expect(screen.getByText('No history for the previous period.')).toBeVisible();
    await user.selectOptions(period, '2024-03');
    expect(screen.getByLabelText('Comparison period')).toHaveValue('previous');
    await user.click(toggle);
    expect(screen.queryByLabelText('Comparison period')).toBeNull();
});

it('does not subtract a carried valuation from a measured gain', async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <Insights assets={[{ ...fund, valuationFrequency: 'annual' }]} persons={[]} />
        </MemoryRouter>
    );
    await user.selectOptions(screen.getByLabelText('Period'), '2024-04');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    const comparison = within(screen.getByRole('table', { name: 'Period comparison' }));
    expect(comparison.getByText('No Snapshot')).toBeVisible();
    expect(comparison.getByRole('row', { name: /Gain\/Loss/ })).toHaveTextContent('—-15—');
});

it('withholds differences when one period has incomplete valuation coverage', async () => {
    const user = userEvent.setup();
    const laterHolding: Asset = {
        ...fund,
        id: 'later',
        name: 'Later recorded holding',
        purchaseDate: '2024-01-01',
        valueHistory: [
            { date: '2024-03-31', value: 100, openingCapital: 100, flowKind: 'opening' },
        ],
    };
    render(
        <MemoryRouter>
            <Insights assets={[fund, laterHolding]} persons={[]} />
        </MemoryRouter>
    );
    await user.selectOptions(screen.getByLabelText('Period'), '2024-03');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    const table = within(screen.getByRole('table', { name: 'Period comparison' }));
    expect(
        within(table.getByRole('row', { name: /Period Return/ }))
            .getAllByRole('cell')
            .at(-1)
    ).toHaveTextContent('—');
    expect(
        within(table.getByRole('row', { name: /Gain\/Loss/ }))
            .getAllByRole('cell')
            .at(-1)
    ).toHaveTextContent('—');
});

it('compares months after a fully withdrawn asset is inactive', async () => {
    const user = userEvent.setup();
    const closed: Asset = {
        ...fund,
        id: 'closed',
        name: 'Sold asset',
        purchaseDate: '2023-12-01',
        valueHistory: [
            { date: '2023-12-01', value: 100, openingCapital: 100, flowKind: 'opening' },
            { date: '2024-01-15', value: 0, investmentChange: -100, flowKind: 'external' },
        ],
    };
    const active: Asset = {
        ...fund,
        valueHistory: fund.valueHistory.map((entry, index) => ({
            ...entry,
            flowKind: index === 0 ? 'opening' : 'external',
            ...(index === 0 ? { openingCapital: 100, investmentChange: 0 } : {}),
        })),
    };
    render(
        <MemoryRouter>
            <Insights assets={[active, closed]} persons={[]} />
        </MemoryRouter>
    );
    await user.selectOptions(screen.getByLabelText('Period'), '2024-03');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    const table = within(screen.getByRole('table', { name: 'Period comparison' }));
    expect(
        within(table.getByRole('row', { name: /Period Return/ }))
            .getAllByRole('cell')
            .at(-1)
    ).toHaveTextContent('-40.00 pp');
    expect(screen.queryByText(/Estimated comparison/)).not.toBeInTheDocument();
});

it('shows estimated differences when one active asset misses a monthly valuation', async () => {
    const user = userEvent.setup();
    const bonds: Asset = {
        ...fund,
        id: 'bonds',
        name: 'Bonds',
        valueHistory: [
            { date: '2024-01-31', value: 100, openingCapital: 100, flowKind: 'opening' },
            { date: '2024-03-31', value: 110, flowKind: 'external' },
        ],
    };
    render(
        <MemoryRouter>
            <Insights assets={[fund, bonds]} persons={[]} />
        </MemoryRouter>
    );
    await user.selectOptions(screen.getByLabelText('Period'), '2024-03');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    const table = within(screen.getByRole('table', { name: 'Period comparison' }));
    expect(
        within(table.getByRole('row', { name: /Period Return/ }))
            .getAllByRole('cell')
            .at(-1)
    ).toHaveTextContent('pp');
    expect(screen.getByText(/Estimated comparison/)).toBeVisible();
    expect(screen.getByText(/Bonds.*February 2024/)).toBeVisible();
    expect(screen.queryByText(/Bonds.*March 2024/)).not.toBeInTheDocument();
});

it('shows known zero differences without requesting valuations for a fully sold portfolio', async () => {
    const user = userEvent.setup();
    const closed: Asset = {
        ...fund,
        purchaseDate: '2023-12-01',
        valueHistory: [
            { date: '2023-12-01', value: 100, openingCapital: 100, flowKind: 'opening' },
            { date: '2024-01-15', value: 0, investmentChange: -100, flowKind: 'external' },
            { date: '2024-03-05', value: 0, flowKind: 'external' },
        ],
    };
    render(
        <MemoryRouter>
            <Insights assets={[closed]} persons={[]} />
        </MemoryRouter>
    );
    await user.selectOptions(screen.getByLabelText('Period'), '2024-03');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    const table = within(screen.getByRole('table', { name: 'Period comparison' }));
    expect(
        within(table.getByRole('row', { name: /Gain\/Loss/ }))
            .getAllByRole('cell')
            .map(cell => cell.textContent)
    ).toEqual(['0', '0', '0']);
    expect(
        within(table.getByRole('row', { name: /Period Return/ }))
            .getAllByRole('cell')
            .at(-1)
    ).toHaveTextContent('—');
    expect(screen.queryByText(/Add a valuation to compare performance/)).not.toBeInTheDocument();
});
