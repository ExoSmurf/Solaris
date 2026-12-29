import type { CameraMode } from '../camera/cameraRig.ts';

interface Status {
    text: string;
    visibility: 'visible' | 'fading' | 'hidden';
}

/**
 * Wybiera tekst i widoczność statusu kamery na podstawie jej trybu.
 * @param mode - tryb kamery z cameraRig
 * @param targetIndex - indeks śledzonego ciała (0 = ciało centralne, przy locie do niego nic nie pokazujemy)
 * @returns
 *   visible: widoczny; fading: zanika (po przybliżeniu); hidden: ukryty od razu
 */
export function cameraStatus(mode: CameraMode, targetIndex: number): Status {
    if (mode === 'travel' && targetIndex !== 0) return { text: 'searching...', visibility: 'visible' };
    if (mode === 'focusLock' || mode === 'focusHold') return { text: 'locking in...', visibility: 'visible' };
    if (mode === 'focusZoom') return { text: 'zooming...', visibility: 'visible' };
    if (mode === 'focused') return { text: 'zooming...', visibility: 'fading' };
    return { text: '', visibility: 'hidden' };
}

/**
 * Podpina status kamery do elementu DOM. Zmienia tekst i atrybut `data-state` tylko wtedy, gdy się zmieniły.
 * Przy `hidden` tekst nie jest czyszczony od razu, żeby nie mignął pusty napis.
 * @param element - element statusu (np. #cameraStatus)
 */
export function createCameraStatus(element: HTMLElement) {
    let lastText: string | null = null;
    let lastVisibility: Status['visibility'] | null = null;

    return {
        /**
         * Wyświetla status.
         * @param status - wynik cameraStatus()
         */
        show({ text, visibility }: Status) {
            if (visibility !== 'hidden' && text !== lastText) {
                element.textContent = text;
                lastText = text;
            }
            if (visibility !== lastVisibility) {
                element.dataset.state = visibility;
                lastVisibility = visibility;
            }
        },
    };
}
