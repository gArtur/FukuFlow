import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { SecuritySettings } from '../../components/settings/SecuritySettings';

const changePassword = vi.fn();
vi.mock('../../contexts/AuthContext', () => ({
    useAuth: () => ({ changePassword, logout: vi.fn() }),
}));

it('explains password requirements and does not send an invalid password', async () => {
    const user = userEvent.setup();
    render(<SecuritySettings />);
    await user.click(screen.getByTestId('change-password-btn'));
    fireEvent.change(screen.getByTestId('current-password-input'), {
        target: { value: 'CurrentPassword123' },
    });
    fireEvent.change(screen.getByTestId('new-password-input'), {
        target: { value: 'lowercaseonly' },
    });
    fireEvent.change(screen.getByTestId('confirm-new-password-input'), {
        target: { value: 'lowercaseonly' },
    });
    await user.click(screen.getByTestId('save-password-btn'));
    expect(screen.getByText(/Use 12–128 characters, including an uppercase letter/)).toBeVisible();
    expect(changePassword).not.toHaveBeenCalled();
});
