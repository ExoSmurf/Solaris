const controllers = new WeakMap();
const views = new WeakMap();

/**
 * Ogranicza przesunięcie tak, żeby krawędź obrazu nie weszła do środka okna.
 * Obraz mniejszy od okna zostaje na środku.
 * @param {number} pan - przesunięcie w px
 * @param {number} imageSize - rozmiar obrazu na ekranie po zoomie
 * @param {number} boxSize - rozmiar okna w tej samej osi
 * @returns {number}
 */
export function clampPan(pan, imageSize, boxSize) {
    const limit = Math.max(0, (imageSize - boxSize) / 2);
    return Math.min(limit, Math.max(-limit, pan));
}

/**
 * Przesunięcie po zmianie zoomu, przy którym punkt pod kursorem zostaje w miejscu.
 * @param {number} pan - obecne przesunięcie
 * @param {number} cursor - pozycja kursora względem środka okna
 * @param {number} oldZoom
 * @param {number} newZoom
 * @returns {number}
 */
export function panAfterZoom(pan, cursor, oldZoom, newZoom) {
    return cursor - (cursor - pan) * (newZoom / oldZoom);
}

/**
 * Ustawia transformację obrazu (zoom i przesunięcie), z ograniczeniem przesunięcia do krawędzi.
 * @param {HTMLImageElement} img
 * @returns {void}
 */
function applyTransform(img) {
    const view = views.get(img);
    const box = img.parentElement;
    view.panX = clampPan(view.panX, img.offsetWidth * view.zoom, box.clientWidth);
    view.panY = clampPan(view.panY, img.offsetHeight * view.zoom, box.clientHeight);
    img.style.transform = `translate(-50%, -50%) translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`;
}

/**
 * Podpina zoom kółkiem i przeciąganie (myszą i dotykiem) do obrazu w dialogu.
 * Ponowne wywołanie dla tego samego obrazu zastępuje poprzednie listenery.
 * @param {HTMLImageElement} img
 * @returns {() => void} odpina listenery
 */
export function setupZoomPan(img) {
    controllers.get(img)?.abort();
    const controller = new AbortController();
    controllers.set(img, controller);
    const { signal } = controller;
    const view = { zoom: 1, panX: 0, panY: 0 };
    views.set(img, view);
    let dragging = false;
    let startX = 0;
    let startY = 0;

    img.addEventListener('wheel', (event) => {
        img.style.transition = 'transform 0.2s';
        event.preventDefault();
        const rect = img.parentElement.getBoundingClientRect();
        const cursorX = event.clientX - rect.left - rect.width / 2;
        const cursorY = event.clientY - rect.top - rect.height / 2;
        const oldZoom = view.zoom;
        view.zoom = event.deltaY < 0 ? Math.min(view.zoom + 0.1, 3) : Math.max(view.zoom - 0.1, 1);
        view.panX = panAfterZoom(view.panX, cursorX, oldZoom, view.zoom);
        view.panY = panAfterZoom(view.panY, cursorY, oldZoom, view.zoom);
        applyTransform(img);
    }, { signal, passive: false });

    img.addEventListener('mousedown', (event) => {
        img.style.transition = 'none';
        dragging = true;
        startX = event.clientX - view.panX;
        startY = event.clientY - view.panY;
        img.style.cursor = 'grabbing';
    }, { signal });

    window.addEventListener('mousemove', (event) => {
        if (!dragging) return;
        view.panX = event.clientX - startX;
        view.panY = event.clientY - startY;
        applyTransform(img);
    }, { signal });

    window.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        img.style.cursor = 'grab';
    }, { signal });

    img.addEventListener('touchstart', (event) => {
        if (event.touches.length !== 1) return;
        img.style.transition = 'none';
        dragging = true;
        startX = event.touches[0].clientX - view.panX;
        startY = event.touches[0].clientY - view.panY;
        img.style.cursor = 'grabbing';
    }, { signal, passive: false });

    window.addEventListener('touchmove', (event) => {
        if (!dragging || event.touches.length !== 1) return;
        view.panX = event.touches[0].clientX - startX;
        view.panY = event.touches[0].clientY - startY;
        applyTransform(img);
        event.preventDefault();
    }, { signal, passive: false });

    window.addEventListener('touchend', () => {
        dragging = false;
        img.style.cursor = 'grab';
    }, { signal });

    img.parentElement.addEventListener('close', () => {
        img.style.transition = 'transform 0.2s';
        view.zoom = 1;
        view.panX = 0;
        view.panY = 0;
        applyTransform(img);
    }, { signal });

    img.style.transition = 'transform 0.2s';
    applyTransform(img);
    return () => controller.abort();
}

/**
 * Przywraca widok bez zoomu i przesunięcia (np. przy zmianie zdjęcia).
 * @param {HTMLImageElement} img
 * @returns {void}
 */
export function resetZoomPan(img) {
    const view = views.get(img);
    if (!view) return;
    view.zoom = 1;
    view.panX = 0;
    view.panY = 0;
    applyTransform(img);
}
