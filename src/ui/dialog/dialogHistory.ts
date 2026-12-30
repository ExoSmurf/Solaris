import { addressOf, dialogAddresses } from '../navigation/address.ts';

const CLOSING_CLASS = 'closing';
const CLOSE_FALLBACK_MS = 400;

const pendingCloses = new WeakMap<HTMLDialogElement, { cancel: () => void }>();

/**
 * Whether the user asks the system to reduce animations.
 */
function prefersReducedMotion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Opens the dialog as modal. If the dialog is just fading out, stops the fading instead of opening it again.
 * It has to be visible first, because the browser does not move the focus into a hidden dialog.
 */
function openDialog(dialog: HTMLDialogElement) {
    const pending = pendingCloses.get(dialog);
    dialog.style.display = 'flex';
    if (pending) pending.cancel();
    else if (!dialog.open) dialog.showModal();
}

/**
 * Closes the dialog with a fade out animation (the `closing` class in CSS) and calls `close()` only after it ends,
 * so the `close` event (and the cleanup attached to it) comes after the animation.
 * With `prefers-reduced-motion` it closes at once. Calling it again during the fading does nothing.
 */
function closeDialog(dialog: HTMLDialogElement) {
    if (pendingCloses.has(dialog)) return;
    if (!dialog.open) {
        dialog.style.display = 'none';
        return;
    }

    const finish = () => {
        cleanup();
        dialog.style.display = 'none';
        dialog.close();
    };
    const onAnimationEnd = (event: AnimationEvent) => {
        if (event.target === dialog) finish();
    };
    const timer = setTimeout(finish, CLOSE_FALLBACK_MS);
    const cleanup = () => {
        clearTimeout(timer);
        dialog.removeEventListener('animationend', onAnimationEnd);
        dialog.classList.remove(CLOSING_CLASS);
        pendingCloses.delete(dialog);
    };

    if (prefersReducedMotion()) {
        finish();
        return;
    }

    pendingCloses.set(dialog, { cancel: cleanup });
    dialog.classList.add(CLOSING_CLASS);
    dialog.addEventListener('animationend', onAnimationEnd);
}

const openDialogs: HTMLDialogElement[] = [];
const listeners = new Set<() => void>();
let goingBack = false;

/**
 * Calls the listener after every opening and closing of a dialog. The closing counts from its start, before the dialog fades out.
 * @returns function that stops it
 */
export function subscribeToDialogs(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/**
 * Whether the dialog with this id is open.
 */
export function isDialogOpen(dialogId: string) {
    return openDialogs.some((dialog) => dialog.id === dialogId);
}

/**
 * How many dialogs are open according to the current entry of the browser history.
 */
function historyDepth(): number {
    return history.state?.dialogDepth ?? 0;
}

/**
 * Opens a dialog over the others and saves it in the history, so the Back button closes it.
 * After Back and Forward the current entry already belongs to a dialog of this depth, so it is used again.
 */
export function openDialogWithHistory(dialogId: string) {
    const dialog = document.getElementById(dialogId) as HTMLDialogElement;
    openDialog(dialog);
    if (openDialogs.includes(dialog)) return;
    openDialogs.push(dialog);
    const address = dialogAddresses[dialogId];
    const save = historyDepth() < openDialogs.length ? 'pushState' : 'replaceState';
    history[save]({ dialogDepth: openDialogs.length }, '', address ? addressOf(address) : location.href);
    for (const listener of listeners) listener();
}

/**
 * Whether any dialog is open.
 */
export function hasOpenDialog() {
    return openDialogs.length > 0;
}

/**
 * Closes the top dialog by going back in the history. The closing itself happens in the `popstate` handler,
 * so the X button, Escape and Back work the same way.
 */
export function closeTopDialog() {
    if (openDialogs.length === 0 || goingBack) return;
    goingBack = true;
    history.go(openDialogs.length - 1 - historyDepth());
}

/**
 * Tidies up the history when the browser closed the top dialog by itself.
 */
export function syncClosedDialog(dialog: HTMLDialogElement) {
    if (openDialogs.at(-1) === dialog) closeTopDialog();
}

/**
 * Closes the dialogs that are not in the current history entry.
 */
function syncWithHistory() {
    goingBack = false;
    while (openDialogs.length > historyDepth()) closeDialog(openDialogs.pop()!);
    for (const listener of listeners) listener();
}

/**
 * Connects Escape and the Back button to closing dialogs.
 */
export function initDialogHistory() {
    history.replaceState({ dialogDepth: 0 }, '');
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeTopDialog();
    });
    window.addEventListener('popstate', syncWithHistory);
}
