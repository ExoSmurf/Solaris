/**
 * Czy przeglądarka udostępnia WebGL (bez akceleracji sprzętowej zwykle go nie ma).
 * @returns {boolean}
 */
export function supportsWebGL() {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
}

/**
 * Pokazuje ekran błędu z instrukcją dla podanego powodu ('webgl', 'autoplay' albo 'load').
 * @param {'webgl'|'autoplay'|'load'} reason
 * @returns {void}
 */
export function showErrorScreen(reason) {
    const screen = document.getElementById('errorScreen');
    if (!screen) return;
    screen.querySelectorAll('[data-for]').forEach((node) => {
        node.hidden = node.dataset.for !== reason;
    });
    screen.hidden = false;
}

/**
 * Ukrywa ekran błędu.
 * @returns {void}
 */
export function hideErrorScreen() {
    const screen = document.getElementById('errorScreen');
    if (screen) screen.hidden = true;
}

/**
 * Przycisk „Włącz” działa w odpowiedzi na kliknięcie, więc przeglądarka pozwala uruchomić wideo.
 * @returns {void}
 */
export function bindErrorScreen() {
    document.getElementById('errorRetry')?.addEventListener('click', () => window.location.reload());
    document.getElementById('errorEnable')?.addEventListener('click', () => {
        const video = document.getElementById('loading');
        video.play().then(hideErrorScreen).catch(() => {});
    });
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
