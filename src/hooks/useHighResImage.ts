import { useState } from 'react';
import { highResUrl } from '../lib/images.ts';

/**
 * Zdjęcie w zwykłej jakości, podmieniane na wersję HD (`nazwa2.webp`), gdy się wczyta.
 * Jeśli w tym czasie pokazano inne zdjęcie, spóźniona wersja HD jest pomijana.
 */
export function useHighResImage() {
    const [src, setSrc] = useState<string>();

    function show(image?: string) {
        setSrc(image);
        if (!image) return;
        const highRes = new Image();
        const highResSrc = highResUrl(image);
        highRes.onload = () => setSrc((current) => (current === image ? highResSrc : current));
        highRes.src = highResSrc;
    }

    return [src, show] as const;
}
