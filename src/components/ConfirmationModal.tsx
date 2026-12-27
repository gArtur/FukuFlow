import React from 'react';
import ModalBase from './ModalBase';
import styles from './ConfirmationModal.module.css';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: React.ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    isDangerous?: boolean;
}

export default function ConfirmationModal({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    isDangerous = false,
}: ConfirmationModalProps) {
    return (
        <ModalBase isOpen={isOpen} onClose={onClose} title={title} className="confirmation-modal">
            <div className="modal-form modal-form-fixed">
                <div className={`modal-fields ${styles.message}`}>
                    {typeof message === 'string' ? <p>{message}</p> : message}
                </div>
                <div className="modal-actions">
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={onClose}
                        data-testid="confirm-cancel"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        className={isDangerous ? 'btn-danger' : 'btn-primary'}
                        onClick={() => {
                            onConfirm();
                            onClose();
                        }}
                        data-testid="confirm-ok"
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </ModalBase>
    );
}
