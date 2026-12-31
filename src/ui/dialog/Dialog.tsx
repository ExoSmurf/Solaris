import type { ReactNode } from 'react';
import { syncClosedDialog } from './dialogHistory.ts';

interface Props {
    id: string;
    label?: string;
    className?: string;
    children: ReactNode;
    onClose?: () => void;
}

/** The browser tells about the closing a moment later. A dialog that was opened again in the meantime stays open. */
export function Dialog({ id, label, className, children, onClose }: Props) {
    return (
        <dialog
            id={id}
            aria-label={label}
            className={className}
            onCancel={(event) => event.preventDefault()}
            onClose={(event) => {
                if (event.target !== event.currentTarget || event.currentTarget.open) return;
                syncClosedDialog(event.currentTarget);
                onClose?.();
            }}
        >
            {children}
        </dialog>
    );
}
