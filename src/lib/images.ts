import { paths } from '../config/settings.ts';

/**
 * Address of a render; the name is `planet-id/file-name`.
 */
export function imageUrl(name: string) {
    return `${paths.renders}${name}.webp`;
}

/**
 * Address of the small picture of a planet.
 */
export function previewUrl(bodyId: string) {
    return `${paths.planets}${bodyId}/preview.webp`;
}

/**
 * Address of the high resolution version: the same name with `-hd` added.
 */
export function highResUrl(url: string) {
    return url.replace('.webp', '-hd.webp');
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
 * Loads images in the background: first all normal versions, then the high resolution ones of the shown image,
 * the next one and the previous one.
 */
export async function preloadImages(urls: string[], shown = 0) {
    if (urls.length === 0) return;
    await Promise.all(urls.map(load));
    for (const step of [0, 1, -1]) await load(highResUrl(urls.at((shown + step) % urls.length)!));
}
