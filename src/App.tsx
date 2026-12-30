import { useState, useEffect } from 'react';
import {
    BrowserRouter,
    Routes,
    Route,
    useNavigate,
    useParams,
    useLocation,
    Navigate,
} from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import './index.css';
import { usePortfolio } from './hooks/usePortfolio';
import { usePersons } from './hooks/usePersons';
import type {
    Asset,
    Person,
    ValueEntry,
    TimeRange,
    SnapshotInput,
    CreateAssetInput,
} from './types';
import { PrivacyProvider, usePrivacy } from './contexts/PrivacyContext';
import { SettingsProvider, useSettings } from './contexts/SettingsContext';
import { PortfolioPerformanceProvider } from './contexts/PortfolioPerformanceContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Header from './components/Header';
import type { HeaderProps } from './components/Header';
import FamilyFilter from './components/FamilyFilter';
import PortfolioDateRange from './components/PortfolioDateRange';
import dateStyles from './components/DateRangePicker.module.css';
import TotalWorthChart from './components/TotalWorthChart';
import AllocationChart from './components/AllocationChart';
import MyMovers from './components/MyMovers';
import AddAssetModal from './components/AddAssetModal';
import AddSnapshotModal from './components/AddSnapshotModal';
import EditSnapshotModal from './components/EditSnapshotModal';
import TransferModal from './components/TransferModal';
import { newUuid } from './utils/uuid';
import ImportCSVModal from './components/ImportCSVModal';
import AssetDetail from './components/AssetDetail';
import Settings from './components/Settings';
import Insights from './components/insights/Insights';
import { loadPreferences } from './components/insights/preferences';
import PortfolioHeatmap from './components/PortfolioHeatmap';
import { useSnapshotActions } from './hooks/useSnapshotActions';
import MigrationTool from './components/MigrationTool';
import SkeletonDashboard from './components/SkeletonDashboard';
import LoginPage from './components/LoginPage';
import SetupPage from './components/SetupPage';
import OnboardingWizard from './components/OnboardingWizard';
import onboardingStyles from './components/Onboarding.module.css';
import Icon from './components/Icon';
import GetStartedHero from './components/GetStartedHero';
import InitialPortfolioOverview from './components/InitialPortfolioOverview';
import RestoreDataModal from './components/RestoreDataModal';
import ScrollToTop from './components/ScrollToTop';
import { hasKnownAssetValue, hasValuationHistory } from './utils/assetGain';
import { generateAssetUrl, resolveAssetFromSlug } from './utils/navigation';

/**
 * Shared logic and state for the application
 */
function AppContent() {
    const { isHidden } = usePrivacy();
    const {
        defaultFilter,
        defaultDateRange,
        assetsFollowGeneral,
        isLoading: settingsLoading,
    } = useSettings();
    const {
        filteredAssets,
        selectedOwner,
        setSelectedOwner,
        stats,
        addAsset,
        deleteAsset,
        updateAsset,
        allAssets,
        isLoading: assetsLoading,
        refreshAssets,
    } = usePortfolio();

    // Use the usePersons hook for person management
    const {
        persons,
        isLoading: personsLoading,
        addPerson,
        updatePerson,
        deletePerson,
        reorderPersons,
    } = usePersons();

    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [insightsAssetId, setInsightsAssetId] = useState('all');
    const insightsPreferences = useState(loadPreferences);
    if (
        !assetsLoading &&
        insightsAssetId !== 'all' &&
        !filteredAssets.some(asset => asset.id === insightsAssetId)
    ) {
        setInsightsAssetId('all');
    }

    // Modal states
    const [showAddModal, setShowAddModal] = useState(false);
    const [showSnapshotModal, setShowSnapshotModal] = useState(false);
    const [showEditSnapshotModal, setShowEditSnapshotModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [transfer, setTransfer] = useState<{
        id: string;
        sourceAssetId?: string;
        editing?: boolean;
    } | null>(null);
    const [editAsset, setEditAsset] = useState<Asset | null>(null);
    const [snapshotAsset, setSnapshotAsset] = useState<Asset | null>(null);
    const [editingSnapshot, setEditingSnapshot] = useState<(ValueEntry & { id: number }) | null>(
        null
    );
    const [showOnboarding, setShowOnboarding] = useState(false);
    const [setupReminderHidden, setSetupReminderHidden] = useState(
        () => localStorage.getItem('onboardingReminderHidden') === 'true'
    );
    const [showRestore, setShowRestore] = useState(false);

    const {
        handleSubmitSnapshot,
        handleUpdateSnapshot,
        handleDeleteSnapshot,
        handleImportSnapshots,
        handleSaveTransfer,
        handleDeleteTransfer,
    } = useSnapshotActions({
        assets: allAssets,
        refreshAssets,
        closeSnapshotModal: () => setShowSnapshotModal(false),
        closeEditSnapshotModal: () => setShowEditSnapshotModal(false),
    });
    // Time range state lifted from TotalWorthChart for sharing with Asset Cards
    const [timeRange, setTimeRange] = useState<TimeRange>(defaultDateRange || '1Y');
    const [customStartDate, setCustomStartDate] = useState<string>('');
    const [customEndDate, setCustomEndDate] = useState<string>('');

    const preferredOwner = persons.some(p => p.id === defaultFilter) ? defaultFilter : 'all';
    useEffect(() => {
        if (!settingsLoading && !personsLoading) setSelectedOwner(preferredOwner);
    }, [settingsLoading, personsLoading, preferredOwner, setSelectedOwner]);

    useEffect(() => {
        if (!settingsLoading) {
            if (defaultDateRange) {
                // eslint-disable-next-line react-hooks/set-state-in-effect
                setTimeRange(defaultDateRange);
            }
        }
    }, [settingsLoading, defaultDateRange]);

    // Navigation handlers
    const handleCardClick = (asset: Asset) => {
        const owner = persons.find(p => p.id === asset.ownerId);
        if (owner) {
            navigate(generateAssetUrl(owner.name, asset.name));
        }
    };

    const handleBackToDashboard = () => {
        navigate('/');
    };

    const handleAssetInsights = (asset: Asset) => {
        if (selectedOwner !== 'all' && selectedOwner !== asset.ownerId) {
            setSelectedOwner(asset.ownerId);
        }
        setInsightsAssetId(asset.id);
        navigate('/insights');
    };

    // Snapshot handlers
    const handleAddSnapshot = (asset: Asset) => {
        setSnapshotAsset(asset);
        setShowSnapshotModal(true);
    };

    // Global snapshot handler (from header) - opens modal with asset selection
    const handleGlobalAddSnapshot = () => {
        setSnapshotAsset(null);
        setShowSnapshotModal(true);
    };

    const handleEditSnapshot = (snapshot: ValueEntry & { id: number }) => {
        if (snapshot.transferId) {
            setTransfer({ id: snapshot.transferId, editing: true });
            return;
        }
        setEditingSnapshot(snapshot);
        setShowEditSnapshotModal(true);
    };

    const handleCloseAddModal = () => {
        setShowAddModal(false);
        setEditAsset(null);
    };

    // Wrapper for deletePerson that also updates the filter if needed
    const handleDeletePerson = async (id: string, requireEmpty = false) => {
        const success = await deletePerson(id, requireEmpty);
        if (success && selectedOwner === id) {
            setSelectedOwner('all');
        }
        return success;
    };

    const hasLocalData =
        localStorage.getItem('wealth-persons') || localStorage.getItem('wealth-portfolio');
    const isInitialLoad =
        (assetsLoading && allAssets.length === 0) || personsLoading || settingsLoading;
    const hasHistory = allAssets.some(hasValuationHistory);

    // Auto-launch the guided onboarding for a fresh install (no people, no assets)
    // or resume a draft until the portfolio has valuation history. A dismissed
    // or completed wizard can only be opened manually.
    useEffect(() => {
        if (isInitialLoad || hasHistory || isHidden || pathname !== '/') return;
        if (localStorage.getItem('onboardingDismissed') === 'true') return;
        const hasProgress = localStorage.getItem('onboardingProgress') !== null;
        if (hasProgress || (persons.length === 0 && allAssets.length === 0)) {
            // One-shot open once data has loaded - this synchronizes UI to loaded
            // state, not a cascading update loop.
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setShowOnboarding(true);
        }
    }, [isInitialLoad, hasHistory, isHidden, pathname, persons.length, allAssets.length]);

    const handleCloseOnboarding = () => {
        localStorage.setItem('onboardingDismissed', 'true');
        setShowOnboarding(false);
        navigate('/');
    };

    const handleCompleteOnboarding = async () => {
        localStorage.setItem('onboardingDismissed', 'true');
        localStorage.removeItem('onboardingProgress');
        await refreshAssets();
        setShowOnboarding(false);
        setSelectedOwner('all');
        navigate('/');
    };

    const hasAssets = allAssets.length > 0;
    const hasValuations = allAssets.some(asset => asset.valueHistory.length > 0);
    const hasKnownValue = allAssets.some(hasKnownAssetValue);
    const filteredHasKnownValue = filteredAssets.some(hasKnownAssetValue);
    const filteredHasValuations = filteredAssets.some(asset => asset.valueHistory.length > 0);
    const filteredHasHistory = filteredAssets.some(hasValuationHistory);
    const hasDraft = localStorage.getItem('onboardingProgress') !== null;

    const openOnboarding = () => {
        if (isHidden) return;
        localStorage.removeItem('onboardingDismissed');
        setShowOnboarding(true);
    };
    const startPortfolio = () => {
        if (isHidden) return;
        if (!hasAssets) openOnboarding();
        else if (pathname === '/' && filteredAssets.length === 0) setShowAddModal(true);
        else if (pathname === '/' && filteredAssets.length === 1)
            handleAddSnapshot(filteredAssets[0]);
        else handleGlobalAddSnapshot();
    };
    const headerProps = {
        onAddSnapshot: !hasAssets || !hasValuations ? startPortfolio : handleGlobalAddSnapshot,
        actionLabel: !hasAssets
            ? 'Add Asset'
            : !hasValuations
              ? 'Add First Valuation'
              : 'Add Snapshot',
        compactSnapshot: true,
    };
    const emptyPortfolio = (insights = false) => (
        <GetStartedHero
            onGetStarted={hasValuations ? handleGlobalAddSnapshot : startPortfolio}
            isPrivate={isHidden}
            onRestore={() => setShowRestore(true)}
            hasOwner={persons.length > 0}
            hasAssets={hasAssets}
            hasValuations={hasValuations}
            hasDraft={hasDraft && !hasAssets && !setupReminderHidden}
            insights={insights}
            onAddAsset={() => setShowAddModal(true)}
        />
    );

    // Show the skeleton dashboard (within the real app shell) instead of a full-screen spinner.
    // This gives users instant visual feedback about the page structure while data loads.
    if (isInitialLoad) {
        return (
            <div className="app">
                <Header {...headerProps} />
                <SkeletonDashboard cardCount={8} />
            </div>
        );
    }

    return (
        <>
            <Routes>
                <Route
                    path="/"
                    element={
                        <div className="app">
                            <Header {...headerProps} />

                            <main className="main-content">
                                {hasDraft &&
                                    !hasHistory &&
                                    !setupReminderHidden &&
                                    !showOnboarding &&
                                    !isHidden && (
                                        <section
                                            className={onboardingStyles.resumeBanner}
                                            aria-label="Continue portfolio setup"
                                        >
                                            <div>
                                                <strong>Continue your portfolio setup</strong>
                                                <p>
                                                    Add more people or assets whenever you are
                                                    ready.
                                                </p>
                                            </div>
                                            <button
                                                className="btn-secondary"
                                                onClick={openOnboarding}
                                            >
                                                Continue setup
                                            </button>
                                            <button
                                                className={onboardingStyles.removeButton}
                                                aria-label="Hide setup reminder"
                                                onClick={() => {
                                                    localStorage.setItem(
                                                        'onboardingReminderHidden',
                                                        'true'
                                                    );
                                                    setSetupReminderHidden(true);
                                                }}
                                            >
                                                <Icon name="close" size={18} />
                                            </button>
                                        </section>
                                    )}
                                {hasLocalData && (
                                    <MigrationTool onComplete={() => window.location.reload()} />
                                )}

                                {(persons.length > 0 || hasValuations) && (
                                    <div className={dateStyles.filterRow}>
                                        <FamilyFilter
                                            persons={persons}
                                            selected={selectedOwner}
                                            onSelect={setSelectedOwner}
                                        />
                                        {(filteredHasHistory || timeRange === 'Custom') && (
                                            <PortfolioDateRange
                                                assets={filteredAssets}
                                                calendarAssets={allAssets}
                                                {...{
                                                    timeRange,
                                                    setTimeRange,
                                                    customStartDate,
                                                    setCustomStartDate,
                                                    customEndDate,
                                                    setCustomEndDate,
                                                }}
                                            />
                                        )}
                                    </div>
                                )}

                                {!hasKnownValue ? (
                                    <>
                                        {(!hasAssets || filteredAssets.length > 0) &&
                                            emptyPortfolio()}
                                        {hasAssets && (
                                            <PortfolioPerformanceProvider
                                                assets={filteredAssets}
                                                window={{ timeRange: 'MAX' }}
                                            >
                                                <MyMovers
                                                    assets={filteredAssets}
                                                    persons={persons}
                                                    onCardClick={handleCardClick}
                                                    onAddSnapshot={handleAddSnapshot}
                                                    onAddAsset={() => setShowAddModal(true)}
                                                />
                                            </PortfolioPerformanceProvider>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        <PortfolioPerformanceProvider
                                            assets={filteredAssets}
                                            window={
                                                filteredHasHistory || timeRange === 'Custom'
                                                    ? {
                                                          assetsFollowGeneral,
                                                          timeRange,
                                                          customStartDate,
                                                          customEndDate,
                                                      }
                                                    : { timeRange: 'MAX' }
                                            }
                                        >
                                            <div className="charts-row">
                                                {filteredHasHistory || timeRange === 'Custom' ? (
                                                    <TotalWorthChart />
                                                ) : (
                                                    <InitialPortfolioOverview
                                                        stats={stats}
                                                        hasValuations={filteredHasValuations}
                                                        hasKnownValue={filteredHasKnownValue}
                                                        hasAssets={filteredAssets.length > 0}
                                                        onAddSnapshot={() => {
                                                            if (filteredAssets.length === 0)
                                                                setShowAddModal(true);
                                                            else if (filteredAssets.length === 1)
                                                                handleAddSnapshot(
                                                                    filteredAssets[0]
                                                                );
                                                            else handleGlobalAddSnapshot();
                                                        }}
                                                    />
                                                )}
                                                <AllocationChart
                                                    stats={stats}
                                                    assets={filteredAssets}
                                                    persons={persons}
                                                />
                                            </div>

                                            <MyMovers
                                                assets={filteredAssets}
                                                persons={persons}
                                                onCardClick={handleCardClick}
                                                onAddSnapshot={handleAddSnapshot}
                                                onAddAsset={() => setShowAddModal(true)}
                                            />
                                        </PortfolioPerformanceProvider>
                                    </>
                                )}
                            </main>

                            <AddAssetModal
                                key={selectedOwner}
                                defaultOwnerId={selectedOwner}
                                isOpen={showAddModal}
                                onClose={handleCloseAddModal}
                                onSubmit={addAsset}
                                editAsset={editAsset}
                                onUpdate={updateAsset}
                                persons={persons}
                            />
                        </div>
                    }
                />

                <Route
                    path="/:ownerSlug/:assetSlug"
                    element={
                        <AssetDetailView
                            headerProps={headerProps}
                            allAssets={allAssets}
                            persons={persons}
                            onAddSnapshot={handleAddSnapshot}
                            onInsights={handleAssetInsights}
                            onEdit={(asset: Asset) => {
                                setEditAsset(asset);
                                setShowAddModal(true);
                            }}
                            onDelete={async (id: string) => {
                                await deleteAsset(id);
                                handleBackToDashboard();
                            }}
                            onEditSnapshot={handleEditSnapshot}
                            setShowImportModal={setShowImportModal}
                            // Modals state passed down
                            editAsset={editAsset}
                            // Edit Snapshot Modal Handling
                            showEditSnapshotModal={showEditSnapshotModal}
                            setShowEditSnapshotModal={setShowEditSnapshotModal}
                            editingSnapshot={editingSnapshot}
                            handleUpdateSnapshot={handleUpdateSnapshot}
                            handleDeleteSnapshot={handleDeleteSnapshot}
                            // Import Modal Handling
                            showImportModal={showImportModal}
                            onImport={handleImportSnapshots}
                            showAddModal={showAddModal}
                            onCloseAddModal={handleCloseAddModal}
                            onAddAsset={addAsset}
                            onUpdateAsset={updateAsset}
                        />
                    }
                />

                <Route
                    path="/insights"
                    element={
                        <div className="app">
                            <Header {...headerProps} />
                            <main className="main-content">
                                {!hasAssets ? (
                                    emptyPortfolio(true)
                                ) : (
                                    <Insights
                                        assets={allAssets}
                                        persons={persons}
                                        owner={selectedOwner}
                                        onOwner={setSelectedOwner}
                                        assetId={insightsAssetId}
                                        onAsset={setInsightsAssetId}
                                        preferencesState={insightsPreferences}
                                        emptyState={
                                            !hasHistory && insightsAssetId === 'all'
                                                ? emptyPortfolio(true)
                                                : undefined
                                        }
                                    />
                                )}
                            </main>
                        </div>
                    }
                />
                <Route
                    path="/heatmap"
                    element={
                        <div className="app">
                            <Header {...headerProps} />
                            <main className="main-content">
                                {!hasHistory ? (
                                    emptyPortfolio(true)
                                ) : (
                                    <PortfolioHeatmap
                                        owner={selectedOwner}
                                        onOwner={setSelectedOwner}
                                        assets={allAssets}
                                        persons={persons}
                                    />
                                )}
                            </main>
                        </div>
                    }
                />

                <Route
                    path="/settings"
                    element={
                        <div className="app">
                            <Header {...headerProps} />
                            <main className="main-content">
                                <Settings
                                    persons={persons}
                                    onAddPerson={addPerson}
                                    onUpdatePerson={updatePerson}
                                    onReorderPersons={reorderPersons}
                                    onDeletePerson={handleDeletePerson}
                                    assets={allAssets}
                                    onRefreshAssets={refreshAssets}
                                    onContinueSetup={
                                        hasDraft && !isHidden ? openOnboarding : undefined
                                    }
                                />
                            </main>
                        </div>
                    }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>

            {showOnboarding && (
                <OnboardingWizard
                    initialOwnerId={selectedOwner}
                    isOpen
                    onClose={handleCloseOnboarding}
                    onComplete={handleCompleteOnboarding}
                    persons={persons}
                    assets={allAssets}
                    addPerson={addPerson}
                    addAsset={addAsset}
                    updateAsset={updateAsset}
                    updatePerson={updatePerson}
                    deletePerson={id => handleDeletePerson(id, true)}
                    deleteAsset={deleteAsset}
                    refreshAssets={refreshAssets}
                />
            )}
            <RestoreDataModal isOpen={showRestore} onClose={() => setShowRestore(false)} />
            <AddSnapshotModal
                isOpen={showSnapshotModal}
                onClose={() => setShowSnapshotModal(false)}
                asset={snapshotAsset}
                assets={allAssets}
                persons={persons}
                onSubmit={handleSubmitSnapshot}
                onTransfer={sourceAssetId => {
                    setShowSnapshotModal(false);
                    setTransfer({ id: newUuid(), sourceAssetId });
                }}
            />
            {transfer && !isHidden && (
                <TransferModal
                    key={transfer.id}
                    {...transfer}
                    assets={allAssets}
                    persons={persons}
                    onClose={() => setTransfer(null)}
                    onSave={handleSaveTransfer}
                    onDelete={handleDeleteTransfer}
                />
            )}
        </>
    );
}

interface AssetDetailViewProps {
    allAssets: Asset[];
    persons: Person[];
    onAddSnapshot: (asset: Asset) => void;
    onInsights: (asset: Asset) => void;
    onEdit: (asset: Asset) => void;
    onDelete: (id: string) => void;
    onEditSnapshot: (snapshot: ValueEntry & { id: number }) => void;
    setShowImportModal: (show: boolean) => void;
    showEditSnapshotModal: boolean;
    setShowEditSnapshotModal: (show: boolean) => void;
    editingSnapshot: (ValueEntry & { id: number }) | null;
    handleUpdateSnapshot: (id: number, data: SnapshotInput) => void | Promise<void>;
    handleDeleteSnapshot: (id: number) => void;
    showImportModal: boolean;
    onImport: (
        assetId: string,
        snapshots: SnapshotInput[]
    ) => Promise<{ success: number; failed: number; errors: string[] }>;
    showAddModal: boolean;
    onCloseAddModal: () => void;
    onAddAsset: (asset: CreateAssetInput) => Promise<Asset | undefined>;
    onUpdateAsset: (id: string, updates: Partial<Omit<Asset, 'id' | 'valueHistory'>>) => void;
    editAsset: Asset | null;
    headerProps: HeaderProps;
}

/**
 * Component for the Asset Detail page
 */
function AssetDetailView({
    allAssets,
    persons,
    onAddSnapshot,
    onInsights,
    onEdit,
    onDelete,
    onEditSnapshot,
    setShowImportModal,
    showEditSnapshotModal,
    setShowEditSnapshotModal,
    editingSnapshot,
    handleUpdateSnapshot,
    handleDeleteSnapshot,
    showImportModal,
    onImport,
    showAddModal,
    onCloseAddModal,
    onAddAsset,
    onUpdateAsset,
    editAsset,
    headerProps,
}: AssetDetailViewProps) {
    const { ownerSlug, assetSlug } = useParams<{ ownerSlug: string; assetSlug: string }>();

    const { asset } = resolveAssetFromSlug(allAssets, persons, ownerSlug, assetSlug);

    if (!asset) {
        return <Navigate to="/" replace />;
    }

    return (
        <div className="app">
            <Header
                {...headerProps}
                actionLabel={asset.valueHistory.length ? 'Add Snapshot' : 'Add First Valuation'}
                compactSnapshot
                onAddSnapshot={() => onAddSnapshot(asset)}
            />
            <main className="main-content">
                <AssetDetail
                    asset={asset}
                    persons={persons}
                    onInsights={() => onInsights(asset)}
                    onEdit={() => onEdit(asset)}
                    onDelete={() => onDelete(asset.id)}
                    onEditSnapshot={onEditSnapshot}
                    onDeleteSnapshot={handleDeleteSnapshot}
                    onOpenImportModal={() => setShowImportModal(true)}
                />
            </main>

            <EditSnapshotModal
                isOpen={showEditSnapshotModal}
                onClose={() => setShowEditSnapshotModal(false)}
                snapshot={editingSnapshot}
                asset={asset}
                isFirst={
                    asset.valueHistory.length > 0 &&
                    [...asset.valueHistory].sort(
                        (a, b) =>
                            a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) ||
                            (a.id ?? 0) - (b.id ?? 0)
                    )[0].id === editingSnapshot?.id
                }
                onSubmit={handleUpdateSnapshot}
                onDelete={handleDeleteSnapshot}
            />

            <ImportCSVModal
                isOpen={showImportModal}
                onClose={() => setShowImportModal(false)}
                assetName={asset.name}
                ownerName={persons.find(p => p.id === asset.ownerId)?.name}
                onImport={snapshots => onImport(asset.id, snapshots)}
            />

            <AddAssetModal
                isOpen={showAddModal}
                onClose={onCloseAddModal}
                onSubmit={onAddAsset}
                editAsset={editAsset}
                onUpdate={onUpdateAsset}
                persons={persons}
            />
        </div>
    );
}

/**
 * Auth wrapper - shows login/setup pages or main content based on auth state
 */
function AuthenticatedApp() {
    const { isAuthenticated, needsSetup, isLoading } = useAuth();

    // Show loading while checking auth status
    if (isLoading) {
        return (
            <div className="loading-screen">
                <div className="spinner"></div>
                <p>Loading...</p>
            </div>
        );
    }

    // Show setup page for first-time users
    if (needsSetup) {
        return <SetupPage />;
    }

    // Show login page for unauthenticated users
    if (!isAuthenticated) {
        return <LoginPage />;
    }

    // Show main app for authenticated users
    return (
        <SettingsProvider>
            <PrivacyProvider>
                <AppContent />
            </PrivacyProvider>
        </SettingsProvider>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <ScrollToTop />
            <AuthProvider>
                <AuthenticatedApp />
                <Toaster position="bottom-right" />
            </AuthProvider>
        </BrowserRouter>
    );
}
