import { showErrorScreen } from './ui/ErrorScreen.tsx';

/**
 * Czy przeglądarka udostępnia WebGL (bez akceleracji sprzętowej zwykle go nie ma).
 */
function supportsWebGL() {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
}

/**
 * Wymuszony błąd do podglądu na serwerze deweloperskim: `?forceError=webgl`.
 * Na produkcji zawsze zwraca null.
 */
function forcedError(): 'webgl' | null {
    if (!import.meta.env.DEV) return null;
    const value = new URLSearchParams(window.location.search).get('forceError');
    return value === 'webgl' ? value : null;
}

/**
 * Turns off the browser menu and dragging of page elements: the right button zooms, and images are not files to take.
 * Text fields keep their menu, so pasting still works.
 */
function blockBrowserGestures() {
    document.addEventListener('contextmenu', (event) => {
        if (!(event.target as Element).closest?.('input, textarea')) event.preventDefault();
    });
    document.addEventListener('dragstart', (event) => event.preventDefault());
}

blockBrowserGestures();

if (forcedError() === 'webgl' || !supportsWebGL()) {
    showErrorScreen('webgl');
} else {
    import('./app.tsx').catch((error) => {
        console.error(error);
        showErrorScreen('load');
    });
}
