import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import Icon from './Icon';

interface ModalBaseProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: ReactNode;
    className?: string;
    overlayClassName?: string;
    testId?: string;
    initialFocus?: RefObject<HTMLElement | null>;
    busy?: boolean;
}

export default function ModalBase({
    isOpen,
    onClose,
    title,
    children,
    className = '',
    overlayClassName = '',
    testId,
    initialFocus,
    busy = false,
}: ModalBaseProps) {
    const dialog = useRef<HTMLDialogElement>(null);
    const headingId = useId();

    useLayoutEffect(() => {
        const modal = dialog.current;
        if (!isOpen || !modal) return;
        const trigger = document.activeElement;
        if (modal.showModal) modal.showModal();
        else modal.setAttribute('open', '');
        initialFocus?.current?.focus();
        return () => {
            modal.close?.();
            if (trigger instanceof HTMLElement && trigger.isConnected) {
                trigger.focus({ preventScroll: true });
            }
        };
    }, [isOpen, initialFocus]);

    if (!isOpen) return null;

    return (
        <dialog
            ref={dialog}
            className={`modal-overlay native-modal ${overlayClassName}`.trim()}
            aria-labelledby={headingId}
            data-testid={testId}
            onCancel={event => {
                event.preventDefault();
                if (!busy) onClose();
            }}
            onClick={event => {
                if (event.target === event.currentTarget && !busy) onClose();
            }}
        >
            <div className={`modal ${className}`.trim()}>
                <header className="modal-header">
                    <h2 className="modal-title" id={headingId}>
                        {title}
                    </h2>
                    <button
                        className="modal-close"
                        onClick={onClose}
                        type="button"
                        aria-label="Close modal"
                        disabled={busy}
                    >
                        <Icon name="close" />
                    </button>
                </header>
                {children}
            </div>
        </dialog>
    );
}
