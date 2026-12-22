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

it('falls back to Everyone when a saved owner no longer exists', () => {
    const first = open();
    fireEvent.change(screen.getByLabelText('Portfolio owner'), { target: { value: 'owner' } });
    click('Report settings');
    click('Save as default');
    first.unmount();
    open([]);
    expect(screen.getByLabelText('Portfolio owner')).toHaveValue('all');
});
