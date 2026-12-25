import { cx } from '../utils/cx';
import styles from './Header.module.css';
import { usePrivacy } from '../contexts/PrivacyContext';

import { useNavigate, useMatch } from 'react-router-dom';

export interface HeaderProps {
    onAddSnapshot: () => void;
    compactSnapshot?: boolean;
}

export default function Header({ onAddSnapshot, compactSnapshot }: HeaderProps) {
    const { isHidden, togglePrivacy } = usePrivacy();
    const navigate = useNavigate();
    const insights = useMatch('/insights');
    const heatmap = useMatch('/heatmap');
    const settings = useMatch('/settings');
    const current = insights || heatmap ? 'Insights' : settings ? 'Settings' : 'Dashboard';

    return (
        <header className={cx('header', styles.bar, compactSnapshot && styles.withSnapshot)}>
            <div className={cx('header-content', styles.content)}>
                <button
                    className={cx('header-logo', styles.brand)}
                    onClick={() => navigate('/')}
                    aria-label="FukuFlow home"
                >
                    <img src="/logo.svg" alt="" className="header-logo-icon" />
                    <span className="header-title">FukuFlow</span>
                </button>
                <div className={cx('header-actions', styles.actions)}>
                    <nav aria-label="Main" className={styles.navigation}>
                        <button
                            className="icon-btn"
                            onClick={() => navigate('/')}
                            aria-current={current === 'Dashboard' ? 'page' : undefined}
                            title="Dashboard"
                            aria-label="Dashboard"
                        >
                            <svg
                                aria-hidden="true"
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <rect x="3" y="3" width="7" height="7"></rect>
                                <rect x="14" y="3" width="7" height="7"></rect>
                                <rect x="14" y="14" width="7" height="7"></rect>
                                <rect x="3" y="14" width="7" height="7"></rect>
                            </svg>
                            <span>Dashboard</span>
                        </button>

                        <button
                            className="icon-btn"
                            onClick={() => navigate('/insights')}
                            aria-current={current === 'Insights' ? 'page' : undefined}
                            title="Insights"
                            aria-label="Insights"
                        >
                            <svg
                                aria-hidden="true"
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M3 3v18h18M8 16v-5m5 5V5m5 11V8" />
                            </svg>
                            <span>Insights</span>
                        </button>

                        <button
                            className="icon-btn"
                            onClick={() => navigate('/settings')}
                            aria-current={current === 'Settings' ? 'page' : undefined}
                            title="Settings"
                            aria-label="Settings"
                        >
                            <svg
                                aria-hidden="true"
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <circle cx="12" cy="12" r="3"></circle>
                                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                            </svg>
                        </button>
                    </nav>
                    <button
                        className={cx('icon-btn', isHidden && 'active')}
                        onClick={togglePrivacy}
                        title={isHidden ? 'Show amounts' : 'Hide amounts'}
                    >
                        {isHidden ? (
                            <svg
                                aria-hidden="true"
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                                <path d="M1 1l22 22" />
                                <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                            </svg>
                        ) : (
                            <svg
                                aria-hidden="true"
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                            </svg>
                        )}
                    </button>
                    <button
                        className={cx(styles.snapshot, compactSnapshot && styles.compactSnapshot)}
                        aria-label="Add Snapshot"
                        onClick={onAddSnapshot}
                        disabled={isHidden}
                        title={isHidden ? 'Disabled in Private Mode' : 'Add Snapshot'}
                        data-testid="add-snapshot-btn"
                    >
                        <span aria-hidden="true">+</span>
                        <span>
                            <span className={styles.verb}>Add </span>Snapshot
                        </span>
                    </button>
                </div>
            </div>
        </header>
    );
}
