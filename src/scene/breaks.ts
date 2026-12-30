/** Longest time in milliseconds that preparing the systems may take from one frame. */
const BUDGET = 8;
/** In a hidden tab the browser draws no frames, so the work goes on after this many milliseconds. */
const HIDDEN_WAIT = 50;

/**
 * Waits for the next frame.
 */
export function nextFrame() {
    return new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, HIDDEN_WAIT);
        requestAnimationFrame(() => {
            clearTimeout(timer);
            resolve();
        });
    });
}

/**
 * Splits long work between frames, so the page stays smooth. Call the result between the steps of the work:
 * it waits for the next frame only when this one has already used its time.
 */
export function createBreaks() {
    let start = performance.now();
    return async () => {
        if (performance.now() - start < BUDGET) return;
        await nextFrame();
        start = performance.now();
    };
}
