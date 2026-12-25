import styles from './Settings.module.css';

export default function AssetCount({ count }: { count: number }) {
    return (
        <span className={styles.assetCount}>
            {count} {count === 1 ? 'asset' : 'assets'}
        </span>
    );
}
