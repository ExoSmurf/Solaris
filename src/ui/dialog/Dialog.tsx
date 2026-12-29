import type { ReactNode } from 'react';
import { syncClosedDialog } from '../dialogHistory.ts';

interface Props {
    id: string;
    children: ReactNode;
    onClose?: () => void;
}

export function Dialog({ id, children, onClose }: Props) {
    return (
        <dialog
            id={id}
            onCancel={(event) => event.preventDefault()}
            onClose={(event) => {
                if (event.target !== event.currentTarget) return;
                syncClosedDialog(event.currentTarget);
                onClose?.();
            }}
        >
            {children}
        </dialog>
    );
}
