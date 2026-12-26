import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi, afterEach } from 'vitest';
import Insights from '../../components/insights/Insights';

vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'USD', defaultFilter: 'all', formatAmount: String }),
}));

const owner = { id: 'owner', name: 'Owner' };
function open(persons = [owner]) {
    return render(
        <MemoryRouter>
            <Insights assets={[]} persons={persons} />
        </MemoryRouter>
    );
}
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
});

it('saves only explicitly and resolves a relative opening date across years', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 11, 15));
    const first = open();
    click('Quarter');
    click('Previous period');
    click('Waterfall');
    click('Report settings');
    click('Save as default');
    click('Month');
    first.unmount();
    vi.setSystemTime(new Date(2026, 0, 15));
    const second = open();
    expect(screen.getByLabelText('Period')).toHaveValue('2025-07');
    expect(screen.getByRole('button', { name: 'Waterfall' })).toHaveAttribute(
        'aria-pressed',
        'true'
    );
    click('Report settings');
    click('Reset to defaults');
    expect(screen.getByLabelText('Period')).toHaveValue('2025-12');
    second.unmount();
    open();
    expect(screen.getByRole('button', { name: 'Summary' })).toHaveAttribute('aria-pressed', 'true');
});

it('keeps the active person when report preferences reset', () => {
    open();
    click('Owner');
    click('Report settings');
    click('Reset to defaults');
    expect(screen.getByRole('button', { name: 'Owner' })).toHaveAttribute('aria-pressed', 'true');
});

it('preserves the visible Trends range when changing the opening period within it', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 7, 15));
    open();
    click('Next period');
    const range = screen.getByRole('button', { name: '1Y' });
    expect(range).toHaveAccessibleDescription('Sep 1, 2024 – Aug 31, 2025');
    click('Report settings');
    fireEvent.change(screen.getByLabelText('Opening period'), { target: { value: '1' } });
    expect(screen.getByLabelText('Period')).toHaveValue('2025-07');
    expect(range).toHaveAccessibleDescription('Sep 1, 2024 – Aug 31, 2025');
});

it('persists the pinned comparison and clears it on reset', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 5, 10));
    const first = open();
    click('Compare');
    fireEvent.change(screen.getByLabelText('Comparison period'), { target: { value: '2025-01' } });
    click('Report settings');
    click('Save as default');
    first.unmount();
    open();
    expect(screen.getByLabelText('Comparison period')).toHaveValue('2025-01');
    click('Report settings');
    click('Reset to defaults');
    click('Compare');
    expect(screen.getByLabelText('Comparison period')).toHaveValue('2025-04');
});

it('migrates an old saved range without resetting other report preferences', () => {
    localStorage.setItem(
        'fukuflow-insights-v1',
        JSON.stringify({
            unit: 'Quarter',
            offset: 1,
            display: 'Waterfall',
            compare: false,
            pinned: null,
            view: 'Table',
            metric: 'result',
            pair: false,
            range: 6,
            ranking: 'currency',
            limit: 3,
        })
    );
    open();
    expect(screen.getByRole('button', { name: '2Y' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Waterfall' })).toHaveAttribute(
        'aria-pressed',
        'true'
    );
    expect(screen.getByRole('button', { name: 'Table' })).toHaveAttribute('aria-pressed', 'true');
});
