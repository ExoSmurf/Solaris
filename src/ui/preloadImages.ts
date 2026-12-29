/**
 * Tworzy preloader zdjęć, który ładuje każdy adres tylko raz, żeby przeglądarka miała je w cache,
 * zanim zostaną pokazane.
 * @param load - funkcja ładująca jeden adres; domyślnie tworzy `new Image()`
 */
export function createImagePreloader(load: (url: string) => unknown = defaultLoad) {
    const requested = new Set<string>();

    return {
        /**
         * Zaczyna ładować zdjęcia, których jeszcze nie ładowano.
         * @param urls - adresy zdjęć
         * @returns ile nowych adresów zaczęto ładować
         */
        preload(urls: string[]) {
            let started = 0;
            for (const url of urls) {
                if (!url || requested.has(url)) continue;
                requested.add(url);
                load(url);
                started++;
            }
            return started;
        },
    };
}

/**
 * Domyślne ładowanie: tworzy obrazek poza stroną, co wystarczy, żeby przeglądarka go pobrała i zapisała w cache.
 * @param url - adres zdjęcia
 */
function defaultLoad(url: string) {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    return image;
}

/**
 * Adresy zdjęć planety: wersja zwykła (.webp) i wysokiej rozdzielczości (2.webp), w tej kolejności.
 * @param images - nazwy zdjęć z config/info.js
 * @param basePath - katalog zdjęć (paths.images)
 */
export function planetImageUrls(images: string[] | undefined, basePath: string) {
    return (images ?? []).flatMap((name) => [`${basePath}${name}.webp`, `${basePath}${name}2.webp`]);
}
