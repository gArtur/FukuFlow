import Icon from './Icon';
import styles from './Onboarding.module.css';

interface Props {
    onGetStarted: () => void;
    onRestore: () => void;
    hasOwner: boolean;
    isPrivate?: boolean;
    hasAssets?: boolean;
    hasValuations?: boolean;
    hasDraft?: boolean;
    insights?: boolean;
    onAddAsset?: () => void;
}

export default function GetStartedHero({
    onGetStarted,
    onRestore,
    hasOwner,
    isPrivate = false,
    hasAssets = false,
    hasValuations = false,
    hasDraft = false,
    insights = false,
    onAddAsset,
}: Props) {
    const tasks = [
        { title: 'Secure your portfolio', done: true, description: 'Password created' },
        { title: 'Set up your portfolio', done: hasOwner, description: 'Currency and asset owner' },
        {
            title: 'Add your first asset',
            done: hasAssets,
            description: 'Choose what you want to track',
        },
        {
            title: 'Record its first valuation',
            done: hasValuations,
            description: 'Set your starting Total Worth',
        },
    ];
    return (
        <section className={styles.emptyPage} data-testid="get-started-hero">
            <h1 className={styles.pageTitle}>{insights ? 'Insights' : 'Your portfolio'}</h1>
            <div className={styles.emptyGrid}>
                <div className={styles.emptyIntro}>
                    <Icon name={insights ? 'chartPie' : 'wallet'} size={32} />
                    <h2>
                        {insights
                            ? 'Understand how your wealth changes'
                            : hasAssets
                              ? 'Record your first valuation'
                              : 'Start tracking your wealth'}
                    </h2>
                    <p>
                        {insights
                            ? 'Record valuations over time to compare investment performance, track returns and see your monthly trends.'
                            : hasAssets
                              ? 'Record a value for an asset to see your Total Worth and begin tracking changes over time.'
                              : 'Add your first asset to see your Total Worth and how it changes over time.'}
                    </p>
                    <button
                        className="btn-primary"
                        onClick={onGetStarted}
                        disabled={isPrivate}
                        title={isPrivate ? 'Disabled in Private Mode' : undefined}
                        data-testid="get-started-btn"
                    >
                        <Icon name="plus" size={17} />{' '}
                        {hasValuations
                            ? 'Add Snapshot'
                            : hasAssets
                              ? 'Add first valuation'
                              : hasDraft
                                ? 'Continue portfolio setup'
                                : 'Add your first asset'}
                    </button>
                    {!hasAssets && (
                        <button className={styles.textButton} onClick={onRestore}>
                            Restore from backup
                        </button>
                    )}
                </div>
                {insights ? (
                    <section className={styles.featureList}>
                        <h2>Your insights will grow with your portfolio</h2>
                        <ul>
                            <li>
                                <strong>Portfolio performance</strong>
                                <p>Measure how your investments change in value.</p>
                            </li>
                            <li>
                                <strong>Monthly trends</strong>
                                <p>Track progress across reporting periods.</p>
                            </li>
                            <li>
                                <strong>Asset comparison</strong>
                                <p>Understand which assets contribute to your Gain/Loss.</p>
                            </li>
                        </ul>
                    </section>
                ) : (
                    <section className={styles.checklist}>
                        <h2>Portfolio setup</h2>
                        <ol>
                            {tasks.map(task => (
                                <li key={task.title} data-complete={task.done}>
                                    <Icon name={task.done ? 'circleCheck' : 'circle'} size={22} />
                                    <span>
                                        {task.title}
                                        <small>{task.description}</small>
                                    </span>
                                </li>
                            ))}
                        </ol>
                    </section>
                )}
            </div>
            {!insights && !hasAssets && (
                <section className={styles.emptyAssets}>
                    <header>
                        <h2>My Assets</h2>
                        <span>0 assets</span>
                    </header>
                    <p>
                        Your assets will appear here.{' '}
                        {hasOwner && onAddAsset && (
                            <button
                                className={styles.textButton}
                                onClick={onAddAsset}
                                data-testid="add-asset-btn"
                            >
                                Add an asset manually
                            </button>
                        )}
                    </p>
                </section>
            )}
        </section>
    );
}
