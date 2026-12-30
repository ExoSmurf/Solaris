import { dialogAddresses } from '../navigation/address.ts';

const CLOSING_CLASS = 'closing';
const CLOSE_FALLBACK_MS = 400;

const pendingCloses = new WeakMap<HTMLDialogElement, { cancel: () => void }>();

/**
 * Czy użytkownik prosi system o ograniczenie animacji.
 */
function prefersReducedMotion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Otwiera dialog jako modalny. Jeśli dialog właśnie znika, przerywa zanikanie zamiast otwierać go od nowa.
 */
function openDialog(dialog: HTMLDialogElement) {
    const pending = pendingCloses.get(dialog);
    if (pending) pending.cancel();
    else if (!dialog.open) dialog.showModal();
    dialog.style.display = 'flex';
}

/**
 * Zamyka dialog z animacją zanikania (klasa `closing` w CSS), a `close()` wywołuje dopiero po jej końcu,
 * więc zdarzenie `close` (i sprzątanie podpięte pod nie) przychodzi po animacji.
 * Przy `prefers-reduced-motion` zamyka od razu. Ponowne wywołanie w trakcie zanikania nic nie robi.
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
    const address = dialogAddresses[dialogId];
    history.pushState({ dialogDepth: openDialogs.length }, '', address ? `#${address}` : location.href);
}

/**
 * Whether any dialog is open.
 */
export function hasOpenDialog() {
    return openDialogs.length > 0;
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
    history.replaceState({ dialogDepth: 0 }, '');
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeTopDialog();
    });
    window.addEventListener('popstate', syncWithHistory);
}
