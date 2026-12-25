import Icon from './Icon';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import '../styles/login_styles.css';

export default function LoginPage() {
    const { login } = useAuth();
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);

        const result = await login(password);

        if (!result.success) {
            setError(result.error || 'Login failed');
            setPassword('');
        }

        setIsLoading(false);
    };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <div className="auth-logo">
                    <img src="/logo.svg" alt="FukuFlow" />
                </div>
                <h1 className="auth-title">FukuFlow</h1>
                <p className="auth-subtitle">Enter your password to continue</p>

                <form onSubmit={handleSubmit} className="auth-form" data-testid="login-form">
                    <div className="auth-input-group">
                        <input
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            placeholder="Password"
                            className="auth-input"
                            autoFocus
                            disabled={isLoading}
                            data-testid="login-password"
                        />
                        <button
                            type="button"
                            className="auth-toggle-password"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            disabled={isLoading}
                        >
                            <Icon name={showPassword ? 'eyeOff' : 'eye'} />
                        </button>
                    </div>

                    {error && (
                        <div className="auth-error" data-testid="login-error">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="auth-button"
                        disabled={isLoading || !password}
                        data-testid="login-submit"
                    >
                        {isLoading ? 'Unlocking...' : 'Unlock'}
                    </button>
                </form>
            </div>
        </div>
    );
}
