import { paths } from '../config/settings.ts';

/**
 * Adres zdjęcia o nazwie z config/info.ts.
 */
export function imageUrl(name: string, basePath = paths.images) {
    return `${basePath}${name}.webp`;
}

/**
 * Adres wersji w wysokiej rozdzielczości: ta sama nazwa z dopisanym `2`.
 */
export function highResUrl(url: string) {
    return url.replace('.webp', '2.webp');
}

const requested = new Map<string, Promise<void>>();

/**
 * Loads an image into the browser cache, each address only once. A failed image also ends the waiting.
 */
function load(url: string) {
    const known = requested.get(url);
    if (known) return known;
    const loading = new Promise<void>((resolve) => {
        const image = new Image();
        image.onload = image.onerror = () => resolve();
        image.src = url;
    });
    requested.set(url, loading);
    return loading;
}

/**
 * Loads images in the background: first all normal versions, then the high resolution ones, one after another.
 */
export async function preloadImages(urls: string[]) {
    await Promise.all(urls.map(load));
    for (const url of urls) await load(highResUrl(url));
}
