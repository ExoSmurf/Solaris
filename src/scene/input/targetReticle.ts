import { easterEggs } from '../../config/settings.ts';
import type { CameraMode } from '../camera/cameraRig.ts';
import type { Frame, Point } from '../math.ts';
import type { Scrambler } from '../../lib/scrambleText.ts';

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
            return bodyId === 'pluto' && now - hoverSince >= easterEggs.plutoDwell * 1000 ? PLUTO_LABEL : name;
        },

        /** Kursor opuścił planetę. */
        clear() {
            hoveredId = null;
        },
    };
}

export type CursorAction = 'target' | 'zoom-in' | 'zoom-out' | 'none';

export interface Candidate extends Point {
    index: number;
    radius: number;
}

/**
 * Wybiera ciało pod kursorem na ekranie: trafienie liczy się w promieniu większym niż sama planeta
 * (promień ciała × hitScale, ale nie mniej niż minHitRadius), a z kilku trafionych wygrywa najbliższe kursorowi.
 * @param pointer - pozycja kursora w pikselach
 * @param candidates - środki i promienie ciał na ekranie w pikselach
 * @param config - `hud.hover` z config/settings.ts
 * @returns indeks ciała albo -1, gdy kursor nie jest przy żadnym
 */
export function pickOnScreen(
    pointer: Point,
    candidates: Candidate[],
    config: { minHitRadius: number; hitScale: number },
) {
    let best = -1;
    let bestDistance = Infinity;
    for (const { index, x, y, radius } of candidates) {
        const distance = Math.hypot(pointer.x - x, pointer.y - y);
        const reach = Math.max(radius * config.hitScale, config.minHitRadius);
        if (distance <= reach && distance < bestDistance) {
            best = index;
            bestDistance = distance;
        }
    }
    return best;
}

/**
 * Co kursor może teraz zrobić: wycelować w planetę, przybliżyć albo oddalić zalockowaną planetę, albo nic.
 * @param cameraMode - tryb kamery (cameraRig.mode)
 * @param hovering - czy kursor jest nad planetą, którą można wybrać
 * @param interactive - czy można teraz używać kursora (nic się nie rusza, nie trwa przelot)
 */
export function cursorAction(cameraMode: CameraMode, hovering: boolean, interactive: boolean): CursorAction {
    if (!interactive) return 'none';
    if (hovering) return 'target';
    if (cameraMode === 'follow') return 'zoom-in';
    if (cameraMode === 'focused') return 'zoom-out';
    return 'none';
}

/**
 * Czy naciśnięcie i puszczenie przycisku to kliknięcie, a nie przeciągnięcie (obrót kamery).
 * @param down - pozycja kursora przy naciśnięciu
 * @param up - pozycja kursora przy puszczeniu
 * @param tolerance - największe przesunięcie w pikselach, które dalej jest kliknięciem
 */
export function isClickGesture(down: Point | null, up: Point, tolerance: number) {
    if (!down) return false;
    return Math.hypot(up.x - down.x, up.y - down.y) <= tolerance;
}

/**
 * Tworzy celownik podglądu: ramka wokół planety pod kursorem z nazwą.
 * Stan trafia do `data-state` (hidden / hover); wygląd i animacje są w CSS.
 * @param element - kontener celownika (#targetReticle)
 * @param parts - element na nazwę planety
 * @param scrambler - "odszyfrowanie" nazwy
 * @param config - czas odszyfrowania nazwy i opóźnienie startu w sekundach
 * @returns
 *   hover(frame, name): pokazuje celownik w ramce z bracketFrame(); hide(): chowa
 */
export function createTargetReticle(
    element: HTMLElement,
    parts: { name: HTMLElement },
    scrambler: Scrambler,
    config: { scrambleDuration: number; scrambleDelay: number },
) {
    let state: 'hidden' | 'hover' = 'hidden';
    let label: string | null = null;

    function setState(next: typeof state) {
        if (state === next) return;
        state = next;
        element.dataset.state = next;
    }

    return {
        hover(frame: Frame, name: string) {
            element.style.transform = `translate(${frame.x.toFixed(1)}px, ${frame.y.toFixed(1)}px)`;
            element.style.width = `${frame.size.toFixed(1)}px`;
            element.style.height = `${frame.size.toFixed(1)}px`;
            if (name !== label) {
                label = name;
                parts.name.textContent = name;
                scrambler.reveal([parts.name], config.scrambleDuration, config.scrambleDelay);
            }
            setState('hover');
        },

        hide() {
            if (state !== 'hover') return;
            label = null;
            scrambler.cancel();
            setState('hidden');
        },
    };
}
