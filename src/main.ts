import { showErrorScreen } from './ui/entry/ErrorScreen.tsx';

/**
 * Whether the browser gives access to WebGL 2 (without hardware acceleration it usually does not).
 * The test context is released at once. Otherwise the browser closes it while the planets load, and the page freezes.
 */
function supportsWebGL() {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
}

/**
 * An error forced for preview on the development server: `?forceError=webgl`.
 * In production it always returns null.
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
