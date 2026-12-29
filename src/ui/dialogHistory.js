import { closeDialog, openDialog, preventInstantEscape } from './dialogs.js';

const openDialogs = [];
let goingBack = false;

/**
 * Ile dialogów jest otwartych według bieżącego wpisu w historii przeglądarki.
 * @returns {number}
 */
function historyDepth() {
    return history.state?.dialogDepth ?? 0;
}

/**
 * Otwiera dialog nad pozostałymi i zapisuje to w historii, żeby przycisk Wstecz go zamykał.
 * @param {string} dialogId
 * @returns {void}
 */
export function openDialogWithHistory(dialogId) {
    const dialog = document.getElementById(dialogId);
    openDialog(dialog);
    if (openDialogs.includes(dialog)) return;
    openDialogs.push(dialog);
    history.pushState({ dialogDepth: openDialogs.length }, '');
}

/**
 * Zamyka wierzchni dialog, cofając historię. Samo zamknięcie następuje w obsłudze `popstate`,
 * więc przycisk X, Escape i Wstecz działają tak samo.
 * @returns {void}
 */
export function closeTopDialog() {
    if (openDialogs.length === 0 || goingBack) return;
    goingBack = true;
    history.go(openDialogs.length - 1 - historyDepth());
}

/**
 * Porządkuje historię, gdy przeglądarka sama zamknęła wierzchni dialog.
 * @param {HTMLDialogElement} dialog
 * @returns {void}
 */
export function syncClosedDialog(dialog) {
    if (openDialogs.at(-1) === dialog) closeTopDialog();
}

/**
 * Zamyka dialogi, których nie ma w bieżącym wpisie historii.
 * @returns {void}
 */
function syncWithHistory() {
    goingBack = false;
    while (openDialogs.length > historyDepth()) closeDialog(openDialogs.pop());
}

/**
 * Podpina obsługę Escape i przycisku Wstecz do zamykania dialogów.
 * @returns {void}
 */
export function initDialogHistory() {
    if (historyDepth() > 0) history.replaceState(null, '');
    document.querySelectorAll('dialog').forEach((dialog) => {
        preventInstantEscape(dialog);
        dialog.addEventListener('close', () => syncClosedDialog(dialog));
    });
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeTopDialog();
    });
    window.addEventListener('popstate', syncWithHistory);
}
