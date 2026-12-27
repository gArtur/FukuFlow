import { render, screen, fireEvent, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import DateRangePicker from '../../components/DateRangePicker';
import PortfolioDateRange from '../../components/PortfolioDateRange';
import type { Asset } from '../../types';

const selection = { preset: '1Y', from: '2024-01-01', to: '2024-12-31' } as const;
const bounds = { from: '2023-01-01', to: '2025-01-31' };

it('commits only a valid custom range, and restores the committed range on dismissal', () => {
    const apply = vi.fn();
    const select = vi.fn();
    render(
        <DateRangePicker selection={selection} bounds={bounds} onApply={apply} onSelect={select} />
    );
    const custom = screen.getByRole('button', { name: 'Custom' });
    fireEvent.click(custom);
    let dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('From'), { target: { value: '2025-01-01' } });
    expect(dialog.getByRole('button', { name: 'Apply range' })).toBeDisabled();
    expect(apply).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(custom).toHaveFocus();
    fireEvent.click(custom);
    dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByLabelText('From')).toHaveValue(selection.from);
    fireEvent.change(dialog.getByLabelText('From'), { target: { value: '2024-06-01' } });
    fireEvent.change(dialog.getByLabelText('To'), { target: { value: '2024-06-01' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Apply range' }));
    expect(apply).toHaveBeenCalledWith({ from: '2024-06-01', to: '2024-06-01' });
    fireEvent.click(screen.getByRole('button', { name: '2Y' }));
    expect(select).toHaveBeenCalledWith('2Y');
});

it('selects and applies a full quarter from the period grid', () => {
    const apply = vi.fn();
    render(
        <DateRangePicker
            unit="Quarter"
            selection={selection}
            bounds={bounds}
            onApply={apply}
            onSelect={vi.fn()}
        />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: 'Q2 2024' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Apply range' }));
    expect(apply).toHaveBeenCalledWith({ from: '2024-04-01', to: '2024-06-30' });
});

it('shows range descriptions and navigates to adjacent calendar months', () => {
    render(
        <DateRangePicker
            selection={selection}
            bounds={bounds}
            onApply={vi.fn()}
            onSelect={vi.fn()}
        />
    );
    expect(screen.getByRole('button', { name: '1Y' })).toHaveAccessibleDescription(
        'Jan 1, 2024 – Dec 31, 2024'
    );
    expect(screen.queryByText('Jan 1, 2024 – Dec 31, 2024')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('heading', { name: 'January 2024' })).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: 'Previous calendar page' }));
    expect(dialog.getByRole('heading', { name: 'December 2023' })).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: 'Next calendar page' }));
    expect(dialog.getByRole('heading', { name: 'February 2024' })).toBeVisible();
});

it('offers a valid Custom draft from a relative preset even when the first valuation is recent', () => {
    vi.useFakeTimers();
    try {
        vi.setSystemTime(new Date(2025, 5, 15));
        const asset: Asset = {
            id: 'a',
            ownerId: 'p',
            name: 'Cash',
            category: 'cash',
            currentValue: 100,
            purchaseAmount: 100,
            purchaseDate: '2025-06-01',
            valueHistory: [{ date: '2025-06-01', value: 100, investmentChange: 100 }],
        };
        const props = {
            assets: [asset],
            customStartDate: '',
            customEndDate: '',
            setTimeRange: vi.fn(),
            setCustomStartDate: vi.fn(),
            setCustomEndDate: vi.fn(),
        };
        const { rerender } = render(<PortfolioDateRange {...props} timeRange="MAX" />);
        expect(screen.getByRole('button', { name: 'MAX' })).toHaveAccessibleDescription(
            'Jun 1, 2025 – Jun 15, 2025'
        );
        expect(screen.getByRole('button', { name: '1Y' })).toHaveAccessibleDescription(
            'Jun 15, 2024 – Jun 15, 2025'
        );
        rerender(<PortfolioDateRange {...props} timeRange="1Y" />);
        fireEvent.click(screen.getByRole('button', { name: 'Custom' }));
        const dialog = within(screen.getByRole('dialog'));
        expect(dialog.getByLabelText('From')).toHaveValue('2024-06-15');
        expect(dialog.getByRole('button', { name: 'Apply range' })).toBeEnabled();
    } finally {
        vi.useRealTimers();
    }
});
