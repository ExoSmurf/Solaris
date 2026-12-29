/**
 * Pokazuje zdjęcie w zwykłej jakości i podmienia je na wersję HD (`nazwa2.webp`), gdy się wczyta.
 * Jeśli w tym czasie w elemencie pojawi się inne zdjęcie, spóźniona wersja HD jest pomijana.
 * @param {HTMLImageElement} img
 * @param {string} src - adres zwykłej wersji (`nazwa.webp`)
 * @returns {void}
 */
export function showWithHighRes(img, src) {
    img.src = src;
    const shown = img.src;
    const highRes = new Image();
    highRes.onload = () => {
        if (img.src === shown) img.src = highRes.src;
    };
    highRes.src = src.replace('.webp', '2.webp');
}
