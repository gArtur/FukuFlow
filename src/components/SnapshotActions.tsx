import { cx } from '../utils/cx';
import styles from './SnapshotHistory.module.css';
interface SnapshotActionsProps {
    isHidden: boolean;
    onEdit: () => void;
    onDelete: () => void;
}

const EditIcon = () => (
    <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
);

const DeleteIcon = () => (
    <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    </svg>
);

const disabledStyle = { opacity: 0.5, cursor: 'not-allowed' };

export default function SnapshotActions({ isHidden, onEdit, onDelete }: SnapshotActionsProps) {
    return (
        <div className={cx('history-row-actions', styles.rowActions)}>
            <button
                className="table-action-btn"
                onClick={e => {
                    e.stopPropagation();
                    onEdit();
                }}
                disabled={isHidden}
                aria-label="Edit snapshot"
                title={isHidden ? 'Disabled in Private Mode' : 'Edit'}
                style={isHidden ? disabledStyle : {}}
                data-testid="snapshot-row-edit"
            >
                <EditIcon />
            </button>
            <button
                className="table-action-btn danger"
                onClick={e => {
                    e.stopPropagation();
                    onDelete();
                }}
                disabled={isHidden}
                aria-label="Delete snapshot"
                title={isHidden ? 'Disabled in Private Mode' : 'Delete'}
                style={isHidden ? disabledStyle : {}}
                data-testid="snapshot-row-delete"
            >
                <DeleteIcon />
            </button>
        </div>
    );
}
