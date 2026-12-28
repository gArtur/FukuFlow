import { useState, useEffect, useRef } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import type { Person, Asset } from '../types';
import { cx } from '../utils';
import styles from './settings/Settings.module.css';
import ConfirmationModal from './ConfirmationModal';
import RestoreDataModal from './RestoreDataModal';
import {
    GeneralSettings,
    PeopleSettings,
    CategoriesSettings,
    BackupSettings,
    SecuritySettings,
} from './settings/index';

interface SettingsProps {
    persons: Person[];
    onAddPerson: (name: string) => Promise<unknown>;
    onUpdatePerson: (
        id: string,
        data: { name?: string; displayOrder?: number }
    ) => Promise<unknown>;
    onReorderPersons: (ids: string[]) => Promise<unknown>;
    onDeletePerson: (id: string) => Promise<unknown>;
    assets: Asset[];
    onRefreshAssets: () => void;
    onContinueSetup?: () => void;
}

interface ConfirmConfig {
    isOpen: boolean;
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
    isDangerous: boolean;
}

export default function Settings({
    persons,
    onAddPerson,
    onUpdatePerson,
    onReorderPersons,
    onDeletePerson,
    assets,
    onRefreshAssets,
    onContinueSetup,
}: SettingsProps) {
    const {
        currency,
        setCurrency,
        theme,
        setTheme,
        defaultFilter,
        setDefaultFilter,
        defaultDateRange,
        setDefaultDateRange,
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        showAssetHeatmap,
        setShowAssetHeatmap,
        assetsFollowGeneral,
        setAssetsFollowGeneral,
    } = useSettings();

    // Confirmation Modal State
    const [confirmConfig, setConfirmConfig] = useState<ConfirmConfig>({
        isOpen: false,
        title: '',
        message: null,
        onConfirm: () => {},
        isDangerous: false,
    });

    // Restore Modal State
    const [showRestoreModal, setShowRestoreModal] = useState(false);

    // Active Section State
    const [activeSection, setActiveSection] = useState<string>('general');

    // Highlight the section at the sticky header, even when several sections fit.
    const sidebar = useRef<HTMLElement>(null);
    const requestedSection = useRef<HTMLElement | null>(null);
    function sectionOffset() {
        return window.matchMedia('(max-width: 768px)').matches
            ? 92 + (sidebar.current?.offsetHeight ?? 0)
            : 100;
    }
    useEffect(() => {
        const sections = Array.from(
            document.querySelectorAll<HTMLElement>(`.${styles.settingsSection}`)
        );
        function syncSection() {
            const bottom =
                window.scrollY > 0 &&
                window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
            const target = requestedSection.current;
            const offset = sectionOffset();
            // The final sections can share the same scroll position. Honor an explicit jump.
            if (bottom && target && target.getBoundingClientRect().top >= offset - 3) {
                setActiveSection(target.id);
                return;
            }
            const visible = bottom
                ? sections.at(-1)
                : sections
                      .filter(section => section.getBoundingClientRect().top <= offset + 3)
                      .at(-1);
            setActiveSection(visible?.id ?? 'general');
        }
        syncSection();
        window.addEventListener('scroll', syncSection, { passive: true });
        window.addEventListener('resize', syncSection);
        return () => {
            window.removeEventListener('scroll', syncSection);
            window.removeEventListener('resize', syncSection);
        };
    }, []);

    const scrollToSection = (id: string) => {
        const element = document.getElementById(id);
        if (element) {
            requestedSection.current = element;
            const y = element.getBoundingClientRect().top + window.scrollY - sectionOffset();
            window.scrollTo({
                top: y,
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'instant'
                    : 'smooth',
            });
            setActiveSection(id);
        }
    };

    const handleShowDeleteConfirm = (config: {
        title: string;
        message: React.ReactNode;
        isDangerous: boolean;
        onConfirm: () => void;
    }) => {
        setConfirmConfig({
            isOpen: true,
            ...config,
        });
    };

    return (
        <div className="dashboard-container">
            <div className={styles.settingsLayout}>
                {/* Sidebar Navigation */}
                <nav
                    ref={sidebar}
                    aria-label="Settings sections"
                    className={styles.settingsSidebar}
                >
                    <button
                        className={cx(
                            styles.settingsTab,
                            activeSection === 'general' && styles.active
                        )}
                        aria-current={activeSection === 'general' ? 'location' : undefined}
                        onClick={() => scrollToSection('general')}
                    >
                        General
                    </button>
                    <button
                        className={cx(
                            styles.settingsTab,
                            activeSection === 'people' && styles.active
                        )}
                        aria-current={activeSection === 'people' ? 'location' : undefined}
                        onClick={() => scrollToSection('people')}
                    >
                        People
                    </button>
                    <button
                        className={cx(
                            styles.settingsTab,
                            activeSection === 'categories' && styles.active
                        )}
                        aria-current={activeSection === 'categories' ? 'location' : undefined}
                        onClick={() => scrollToSection('categories')}
                    >
                        Categories
                    </button>
                    <button
                        className={cx(
                            styles.settingsTab,
                            activeSection === 'backup' && styles.active
                        )}
                        aria-current={activeSection === 'backup' ? 'location' : undefined}
                        onClick={() => scrollToSection('backup')}
                    >
                        Backup
                    </button>
                    <button
                        className={cx(
                            styles.settingsTab,
                            activeSection === 'security' && styles.active
                        )}
                        aria-current={activeSection === 'security' ? 'location' : undefined}
                        onClick={() => scrollToSection('security')}
                    >
                        Security
                    </button>
                </nav>

                {/* Content Area */}
                <div className={styles.settingsContent}>
                    <GeneralSettings
                        currency={currency}
                        setCurrency={setCurrency}
                        theme={theme}
                        setTheme={setTheme}
                        defaultFilter={defaultFilter}
                        setDefaultFilter={setDefaultFilter}
                        defaultDateRange={defaultDateRange}
                        setDefaultDateRange={setDefaultDateRange}
                        showAssetHeatmap={showAssetHeatmap}
                        setShowAssetHeatmap={setShowAssetHeatmap}
                        assetsFollowGeneral={assetsFollowGeneral}
                        setAssetsFollowGeneral={setAssetsFollowGeneral}
                        persons={persons}
                        onContinueSetup={onContinueSetup}
                    />

                    <div className={styles.sectionDivider}></div>

                    <PeopleSettings
                        persons={persons}
                        assets={assets}
                        onAddPerson={onAddPerson}
                        onUpdatePerson={onUpdatePerson}
                        onReorderPersons={onReorderPersons}
                        onDeletePerson={onDeletePerson}
                        onRefreshAssets={onRefreshAssets}
                        onShowDeleteConfirm={handleShowDeleteConfirm}
                    />

                    <div className={styles.sectionDivider}></div>

                    <CategoriesSettings
                        categories={categories}
                        assets={assets}
                        addCategory={addCategory}
                        updateCategory={updateCategory}
                        deleteCategory={deleteCategory}
                        onRefreshAssets={onRefreshAssets}
                        onShowDeleteConfirm={handleShowDeleteConfirm}
                    />

                    <div className={styles.sectionDivider}></div>

                    <BackupSettings onShowRestoreModal={() => setShowRestoreModal(true)} />

                    <div className={styles.sectionDivider}></div>

                    <SecuritySettings />
                    <footer className={styles.version}>FukuFlow {__APP_VERSION__}</footer>
                </div>
            </div>

            {/* Modals */}
            <ConfirmationModal
                isOpen={confirmConfig.isOpen}
                onClose={() => setConfirmConfig({ ...confirmConfig, isOpen: false })}
                title={confirmConfig.title}
                message={confirmConfig.message}
                confirmLabel="Delete"
                isDangerous={confirmConfig.isDangerous}
                onConfirm={confirmConfig.onConfirm}
            />

            <RestoreDataModal
                isOpen={showRestoreModal}
                onClose={() => setShowRestoreModal(false)}
            />
        </div>
    );
}
