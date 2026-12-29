/**
 * Czy przeglądarka udostępnia WebGL (bez akceleracji sprzętowej zwykle go nie ma).
 * @returns {boolean}
 */
export function supportsWebGL() {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
}

/**
 * Wymuszony błąd do podglądu na serwerze deweloperskim: `?forceError=webgl` albo `?forceError=autoplay`.
 * Na produkcji zawsze zwraca null.
 * @returns {'webgl'|'autoplay'|null}
 */
export function forcedError() {
    if (!import.meta.env.DEV) return null;
    const value = new URLSearchParams(window.location.search).get('forceError');
    return value === 'webgl' || value === 'autoplay' ? value : null;
}
