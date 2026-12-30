import { useSyncExternalStore } from 'react';
import { isDialogOpen, subscribeToDialogs } from './dialogHistory.ts';

/**
 * Whether the dialog is open. It turns false at once when the dialog starts to fade out.
 */
export function useDialogOpen(dialogId: string) {
    return useSyncExternalStore(subscribeToDialogs, () => isDialogOpen(dialogId));
}
