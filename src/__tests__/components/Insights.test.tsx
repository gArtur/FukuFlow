import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi } from 'vitest';
import Insights from '../../components/insights/Insights';
import { getCurrentMonth, getPreviousMonth } from '../../utils/dateUtils';

it('opens on the previous calendar month and distinguishes missing history from zero', () => {
    render(
        <MemoryRouter>
            <Insights assets={[]} persons={[]} />
        </MemoryRouter>
    );
    expect(screen.getByLabelText('Period')).toHaveValue(getPreviousMonth(getCurrentMonth()));
    expect(screen.getByText('No Snapshot history for this period.')).toBeVisible();
});

vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'USD', defaultFilter: 'all', formatAmount: String }),
}));
