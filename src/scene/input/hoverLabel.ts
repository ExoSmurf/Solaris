const PLUTO_DWELL_MS = 5000;
const PLUTO_LABEL = 'STILL A PLANET TO US';

/**
 * Nazwa planety pod kursorem. Easter egg: Pluton po dłuższym najechaniu dostaje własne hasło.
 */
export function createHoverLabel() {
    let hoveredId: string | null = null;
    let hoverSince = 0;

    return {
        /** Etykieta dla planety, na którą teraz wskazuje kursor. */
        labelFor(bodyId: string, name: string, now = performance.now()) {
            if (hoveredId !== bodyId) {
                hoveredId = bodyId;
                hoverSince = now;
            }
            return bodyId === 'pluto' && now - hoverSince >= PLUTO_DWELL_MS ? PLUTO_LABEL : name;
        },

        /** Kursor opuścił planetę. */
        clear() {
            hoveredId = null;
        },
    };
}
