import { closeDialog, openDialog } from './dialogs.ts';

const openDialogs: HTMLDialogElement[] = [];
let goingBack = false;

/**
 * Ile dialogów jest otwartych według bieżącego wpisu w historii przeglądarki.
 */
function historyDepth(): number {
    return history.state?.dialogDepth ?? 0;
}

/**
 * Otwiera dialog nad pozostałymi i zapisuje to w historii, żeby przycisk Wstecz go zamykał.
 */
export function openDialogWithHistory(dialogId: string) {
    const dialog = document.getElementById(dialogId) as HTMLDialogElement;
    openDialog(dialog);
    if (openDialogs.includes(dialog)) return;
    openDialogs.push(dialog);
    history.pushState({ dialogDepth: openDialogs.length }, '');
}

/**
 * Zamyka wierzchni dialog, cofając historię. Samo zamknięcie następuje w obsłudze `popstate`,
 * więc przycisk X, Escape i Wstecz działają tak samo.
 */
export function closeTopDialog() {
    if (openDialogs.length === 0 || goingBack) return;
    goingBack = true;
    history.go(openDialogs.length - 1 - historyDepth());
}

/**
 * Porządkuje historię, gdy przeglądarka sama zamknęła wierzchni dialog.
 */
export function syncClosedDialog(dialog: HTMLDialogElement) {
    if (openDialogs.at(-1) === dialog) closeTopDialog();
}

/**
 * Zamyka dialogi, których nie ma w bieżącym wpisie historii.
 */
function syncWithHistory() {
    goingBack = false;
    while (openDialogs.length > historyDepth()) closeDialog(openDialogs.pop()!);
}

/**
 * Podpina obsługę Escape i przycisku Wstecz do zamykania dialogów.
 */
export function initDialogHistory() {
    if (historyDepth() > 0) history.replaceState(null, '');
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeTopDialog();
    });
    window.addEventListener('popstate', syncWithHistory);
}
