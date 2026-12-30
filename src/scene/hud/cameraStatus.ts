import type { CameraMode } from '../camera/cameraRig.ts';

interface Status {
    text: string;
    visibility: 'visible' | 'fading' | 'hidden';
}

/**
 * Chooses the text and visibility of the camera status based on its mode.
 * @param mode - camera mode from cameraRig
 * @param targetIndex - index of the tracked body (0 = central body, we show nothing during the flight to it)
 * @returns
 *   visible: shown; fading: fades away (after zooming in); hidden: hidden at once
 */
export function cameraStatus(mode: CameraMode, targetIndex: number): Status {
    if (mode === 'travel' && targetIndex !== 0) return { text: 'searching...', visibility: 'visible' };
    if (mode === 'focusLock' || mode === 'focusHold') return { text: 'locking in...', visibility: 'visible' };
    if (mode === 'focusZoom') return { text: 'zooming...', visibility: 'visible' };
    if (mode === 'focused') return { text: 'zooming...', visibility: 'fading' };
    return { text: '', visibility: 'hidden' };
}

/**
 * Connects the camera status to a DOM element. Changes the text and the `data-state` attribute only when they have changed.
 * With `hidden` the text is not cleared at once, so an empty label does not flash.
 * @param element - the status element (e.g. #cameraStatus)
 */
export function createCameraStatus(element: HTMLElement) {
    let lastText: string | null = null;
    let lastVisibility: Status['visibility'] | null = null;

    return {
        /**
         * Shows the status.
         * @param status - result of cameraStatus()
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
