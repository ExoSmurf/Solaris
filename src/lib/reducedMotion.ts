/**
 * Whether the visitor asks the system for less motion. It asks every time, because the setting can change while the page is open.
 */
export function isMotionReduced() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
