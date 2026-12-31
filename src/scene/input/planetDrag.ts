import { camera, hud } from '../../config/settings.ts';
import { viewportSize } from '../../lib/viewport.ts';

interface Deps {
    canvas: HTMLCanvasElement;
    canDrag: () => boolean;
    /** Turn of the planet in radians: to the right and down. */
    onRotate: (right: number, down: number) => void;
}

/**
 * Turning the close planet with the left button. It can also start on a spot of a render, since spots cover the planet.
 * Letting go after a drag does not count as a click on the spot.
 */
export function createPlanetDrag({ canvas, canDrag, onRotate }: Deps) {
    const listeners = new AbortController();
    const { signal } = listeners;
    let start: { x: number; y: number } | null = null;
    let last = { x: 0, y: 0 };
    let isDragging = false;

    function stop() {
        start = null;
        delete document.documentElement.dataset.dragging;
    }

    window.addEventListener('pointerdown', (event) => {
        isDragging = false;
        const target = event.target as Element;
        const isOnPlanet = target === canvas || target.closest?.('#renderSpots');
        if (event.button !== 0 || !isOnPlanet || !canDrag()) return;
        start = last = { x: event.clientX, y: event.clientY };
    }, { signal });

    window.addEventListener('pointermove', (event) => {
        if (!start) return;
        if (event.buttons !== 1 || !canDrag()) {
            stop();
            return;
        }
        const now = { x: event.clientX, y: event.clientY };
        if (!isDragging && Math.hypot(now.x - start.x, now.y - start.y) < hud.hover.clickTolerance) return;
        isDragging = true;
        document.documentElement.dataset.dragging = 'true';
        const planetRadius = viewportSize().height * camera.focus.fill.height;
        onRotate((now.x - last.x) / planetRadius, (now.y - last.y) / planetRadius);
        last = now;
    }, { signal });

    window.addEventListener('pointerup', stop, { signal });
    window.addEventListener('pointercancel', stop, { signal });
    window.addEventListener('click', (event) => {
        if (isDragging) event.stopPropagation();
        isDragging = false;
    }, { signal, capture: true });

    return {
        /** Removes the listeners. */
        dispose() {
            stop();
            listeners.abort();
        },
    };
}
