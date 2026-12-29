import type { Object3D } from 'three';
import type { Axes, Wobble } from '../../config/systems.ts';
import type { CelestialBody } from '../world/body.ts';

const AXES = ['x', 'y', 'z'] as const;

/**
 * Zamienia czas, który minął od poprzedniej klatki, na liczbę "klatek 60 FPS".
 * Dzięki temu ruch ma tę samą prędkość niezależnie od odświeżania monitora.
 * @param elapsedMs - czas od poprzedniej klatki w milisekundach
 * @param maxFrames - górny limit (chroni przed skokiem po powrocie do karty)
 * @param fps - bazowa liczba klatek na sekundę, do której skalujemy
 * @returns liczba klatek w zakresie 0..maxFrames (0 dla wartości ujemnych i NaN)
 */
export function framesBetween(elapsedMs: number, maxFrames: number, fps = 60) {
    const frames = (elapsedMs * fps) / 1000;
    if (!(frames > 0)) return 0;
    return Math.min(frames, maxFrames);
}

/**
 * Ustawia osie pozycji obiektu na wartości z `values`.
 * @param object - obiekt, którego `position` zmieniamy w miejscu
 * @param values - nowe wartości osi (brakujące pomijane)
 * @param resetMissing - true: brakującą oś ustawia na 0; false: zostawia ją bez zmian
 */
function applyPosition(object: Object3D, values: Axes, resetMissing: boolean) {
    for (const axis of AXES) {
        const value = values[axis];
        if (value !== undefined) object.position[axis] = value;
        else if (resetMissing) object.position[axis] = 0;
    }
}

/**
 * Przesuwa ciało o jeden krok animacji: ustawia pozycje, obraca wokół własnej osi i po orbicie.
 * @param body - ciało do aktualizacji (zmieniane w miejscu)
 * @param frames - ile klatek 60 FPS minęło (patrz framesBetween)
 */
export function advance(body: CelestialBody, frames: number) {
    applyPosition(body.mesh, body.meshOffset, false);
    body.mesh.rotation.y += body.spin * frames;

    if (body.pivot) {
        applyPosition(body.pivot, body.pivotOffset, true);
        body.pivot.rotation.y += body.orbitSpeed * frames;
    }
}

/**
 * Wykonuje kołysanie (wobble) dla każdego ciała, które ma `wobble` w configu.
 * @param bodies - wszystkie ciała aktywnego układu (potrzebne do znalezienia followerów)
 * @param frames - ile klatek 60 FPS minęło
 */
export function applyWobbles(bodies: CelestialBody[], frames: number) {
    for (const body of bodies) {
        if (body.wobble) stepWobble(body, body.wobble, bodies, frames);
    }
}

/**
 * Jeden krok kołysania: po przekroczeniu `limit` zmienia kierunek (clamp) i obraca ciało oraz jego followerów.
 * @param body - ciało z konfiguracją `wobble`; jego `wobbleDown` przechowuje kierunek
 * @param bodies - ciała układu, w których szukamy followerów po `id`
 * @param frames - ile klatek 60 FPS minęło
 */
function stepWobble(body: CelestialBody, wobble: Wobble, bodies: CelestialBody[], frames: number) {
    const { axis, limit, step, followers = [] } = wobble;
    const rotation = body.mesh.rotation;

    if (rotation[axis] > limit) body.wobbleDown = true;
    else if (rotation[axis] < -limit) body.wobbleDown = false;

    const sign = body.wobbleDown ? -1 : 1;
    rotation[axis] += sign * step * frames;

    for (const follower of followers) {
        const target = bodies.find((b) => b.id === follower.id);
        const move = body.wobbleDown ? follower.down : follower.up;
        if (target && move) target.mesh.rotation[move.axis] += sign * move.step * frames;
    }
}
