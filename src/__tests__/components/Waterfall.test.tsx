import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import Waterfall from '../../components/insights/Waterfall';
vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'PLN', formatAmount: String }),
}));

it.each([
    [5000, 3420, 255000, 258420],
    [5000, -7000, 255000, 248000],
    [-1000, 0, 249000, 249000],
    [0, 0, 250000, 250000],
])(
    'traces signed changes %i and %i from opening through closing on both scales',
    async (net, result, middle, closing) => {
        const user = userEvent.setup();
        render(<Waterfall report={{ opening: 250000, net, result, closing }} />);
        for (const button of ['Full scale', 'Zoom in']) {
            expect(
                screen.getByLabelText('Net Investment Changes: 250000 → ' + middle)
            ).toBeVisible();
            expect(screen.getByLabelText('Gain/Loss: ' + middle + ' → ' + closing)).toBeVisible();
            if (button === 'Zoom in') {
                expect(screen.getByText('Scale starts at 0')).toBeVisible();
                expect(screen.getByLabelText('Opening: 0 → 250000')).toBeVisible();
                expect(screen.getByLabelText('Closing: 0 → ' + closing)).toBeVisible();
            } else expect(screen.queryByText('Scale starts at 0')).toBeNull();
            await user.click(screen.getByRole('button', { name: button }));
        }
    }
);
