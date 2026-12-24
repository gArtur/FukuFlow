import { ApiClient } from '../../lib/apiClient';
import { toast } from 'react-hot-toast';
import { getTodayString } from '../../utils';
import styles from './Settings.module.css';

interface BackupSettingsProps {
    onShowRestoreModal: () => void;
}

export default function BackupSettings({ onShowRestoreModal }: BackupSettingsProps) {
    const handleBackup = async () => {
        try {
            const blob = await ApiClient.getBackup();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `FukuFlow-backup-${getTodayString()}.json`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            toast.success('Backup downloaded successfully');
        } catch (error) {
            console.error('Backup failed:', error);
            toast.error('Backup failed');
        }
    };

    return (
        <section id="backup" className={styles.settingsSection}>
            <div className={styles.sectionHeader}>
                <div className={styles.sectionHeaderLeft}>
                    <h2 className={styles.sectionTitle}>Backup</h2>
                </div>
            </div>
            <div className={styles.settingsGroupCard}>
                <div className={styles.dataRow}>
                    <div className={styles.dataBlock}>
                        <div className={styles.dataBlockInfo}>
                            <h3>Save a copy</h3>
                            <p>Save your portfolio, history and settings in a JSON file.</p>
                        </div>
                        <button
                            onClick={handleBackup}
                            className={styles.btnDataAction}
                            data-testid="backup-download-btn"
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
                                <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
                            </svg>
                            Download backup
                        </button>
                    </div>

                    <div className={styles.dataBlock}>
                        <div className={styles.dataBlockInfo}>
                            <h3>Replace current data</h3>
                            <p id="restore-warning">
                                Choosing a file permanently replaces your portfolio, history and
                                settings. Download a copy first.
                            </p>
                        </div>
                        <button
                            onClick={onShowRestoreModal}
                            aria-describedby="restore-warning"
                            className={styles.restore}
                            data-testid="restore-data-btn"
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
                                <path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4" />
                            </svg>
                            Restore backup
                        </button>
                    </div>
                </div>
            </div>
        </section>
    );
}
