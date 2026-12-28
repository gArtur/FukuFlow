import { useState, type FormEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { cx } from '../../utils';
import {
    isPasswordValid,
    PASSWORD_MIN_LENGTH,
    PASSWORD_MAX_LENGTH,
} from '../../utils/passwordPolicy';
import styles from './Settings.module.css';

export function SecuritySettings() {
    const { changePassword, logout } = useAuth();
    const [isChangingPassword, setIsChangingPassword] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        setSuccess(null);

        if (newPassword !== confirmPassword) {
            setError('New passwords do not match');
            return;
        }

        if (!isPasswordValid(newPassword)) {
            setError(
                `Use ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters, including an uppercase letter, a lowercase letter and a number.`
            );
            return;
        }

        setIsLoading(true);
        const result = await changePassword(currentPassword, newPassword);
        setIsLoading(false);

        if (result.success) {
            setSuccess('Password changed successfully');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setIsChangingPassword(false);
        } else {
            setError(result.error || 'Failed to change password');
        }
    };

    const handleLogout = async () => {
        await logout();
    };

    return (
        <section id="security" className={styles.settingsSection}>
            <div className={styles.sectionHeader}>
                <div className={styles.sectionHeaderLeft}>
                    <h2 className={styles.sectionTitle}>Security</h2>
                </div>
            </div>
            <div className={styles.settingsGroupCard}>
                {!isChangingPassword ? (
                    <div className={styles.dataRow}>
                        <div className={styles.dataBlock}>
                            <div className={styles.dataBlockInfo}>
                                <h3>Password</h3>
                                <p>Choose a new password for this account.</p>
                            </div>
                            <button
                                className={styles.btnDataAction}
                                onClick={() => setIsChangingPassword(true)}
                                data-testid="change-password-btn"
                            >
                                <svg
                                    aria-hidden="true"
                                    width="18"
                                    height="18"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2" />
                                </svg>
                                Change password
                            </button>
                        </div>
                        <div className={styles.dataBlock}>
                            <div className={styles.dataBlockInfo}>
                                <h3>Session</h3>
                                <p>End your session on this device.</p>
                            </div>
                            <button
                                className={styles.btnDataAction}
                                onClick={handleLogout}
                                data-testid="logout-btn"
                            >
                                <svg
                                    aria-hidden="true"
                                    width="18"
                                    height="18"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M10 3H4v18h6M10 12h11m-5-5 5 5-5 5" />
                                </svg>
                                Sign out
                            </button>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className={styles.passwordChangeForm}>
                        <div className={styles.passwordFormHeader}>
                            <h3>Change Password</h3>
                            <p>Enter your current password and choose a new one</p>
                        </div>

                        <div className={styles.inputGroup}>
                            <label className={styles.inputLabelSm} htmlFor="currentPassword">
                                CURRENT PASSWORD
                            </label>
                            <input
                                type="password"
                                id="currentPassword"
                                className={styles.inputDark}
                                value={currentPassword}
                                onChange={e => setCurrentPassword(e.target.value)}
                                required
                                disabled={isLoading}
                                data-testid="current-password-input"
                            />
                        </div>
                        <div className={styles.inputGroup}>
                            <label className={styles.inputLabelSm} htmlFor="newPassword">
                                NEW PASSWORD
                            </label>
                            <input
                                type="password"
                                id="newPassword"
                                className={styles.inputDark}
                                value={newPassword}
                                onChange={e => setNewPassword(e.target.value)}
                                required
                                minLength={PASSWORD_MIN_LENGTH}
                                maxLength={PASSWORD_MAX_LENGTH}
                                disabled={isLoading}
                                data-testid="new-password-input"
                            />
                        </div>
                        <div className={styles.inputGroup}>
                            <label className={styles.inputLabelSm} htmlFor="confirmPassword">
                                CONFIRM NEW PASSWORD
                            </label>
                            <input
                                type="password"
                                id="confirmPassword"
                                className={styles.inputDark}
                                value={confirmPassword}
                                onChange={e => setConfirmPassword(e.target.value)}
                                required
                                disabled={isLoading}
                                data-testid="confirm-new-password-input"
                            />
                        </div>

                        {error && <div className={styles.errorMessage}>{error}</div>}
                        {success && <div className={styles.successMessage}>{success}</div>}

                        <div className={styles.passwordFormActions}>
                            <button
                                type="button"
                                className={styles.btnCancel}
                                onClick={() => {
                                    setIsChangingPassword(false);
                                    setError(null);
                                    setCurrentPassword('');
                                    setNewPassword('');
                                    setConfirmPassword('');
                                }}
                                disabled={isLoading}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className={cx(styles.btnDataAction, styles.btnSave)}
                                disabled={
                                    isLoading ||
                                    !currentPassword ||
                                    !newPassword ||
                                    !confirmPassword
                                }
                                data-testid="save-password-btn"
                            >
                                {isLoading ? 'Saving...' : 'Save Password'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </section>
    );
}
