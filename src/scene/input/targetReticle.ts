import { easterEggs } from '../../config/settings.ts';
import type { CameraMode } from '../camera/cameraRig.ts';
import type { Frame, Point } from '../math.ts';
import { viewportSize } from '../../lib/viewport.ts';
import type { Scrambler } from '../../lib/scrambleText.ts';

/** Room that the label needs next to the frame, compared with the width of its second line. */
const LABEL_ROOM = 1.2;
const PLUTO_LABEL = 'STILL A PLANET TO US';

/**
 * Name of the planet under the cursor. Easter egg: Pluto gets its own line after a longer hover.
 */
export function createHoverLabel() {
    let hoveredId: string | null = null;
    let hoverSince = 0;

    return {
        /** Label for the planet that the cursor points at now. */
        labelFor(bodyId: string, name: string, now = performance.now()) {
            if (hoveredId !== bodyId) {
                hoveredId = bodyId;
                hoverSince = now;
            }
            return bodyId === 'pluto' && now - hoverSince >= easterEggs.plutoDwell * 1000 ? PLUTO_LABEL : name;
        },

        /** The cursor left the planet. */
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
 * Chooses the body under the cursor on the screen: a hit counts within a radius bigger than the planet itself
 * (body radius × hitScale, but not less than minHitRadius), and of several hits the one closest to the cursor wins.
 * @param pointer - cursor position in pixels
 * @param candidates - centers and radii of the bodies on the screen in pixels
 * @param config - `hud.hover` from config/settings.ts
 * @returns index of the body, or -1 when the cursor is near none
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
 * What the cursor can do now: aim at a planet, zoom in on or out of the locked planet, or nothing.
 * @param cameraMode - camera mode (cameraRig.mode)
 * @param hovering - whether the cursor is over a planet that can be chosen
 * @param interactive - whether the cursor can be used now (nothing is moving, no warp is going on)
 */
export function cursorAction(cameraMode: CameraMode, hovering: boolean, interactive: boolean): CursorAction {
    if (!interactive) return 'none';
    if (hovering) return 'target';
    if (cameraMode === 'follow') return 'zoom-in';
    if (cameraMode === 'focused') return 'zoom-out';
    return 'none';
}

/**
 * Whether pressing and releasing the button is a click and not a drag (turning the camera).
 * @param down - cursor position at the press
 * @param up - cursor position at the release
 * @param tolerance - the biggest movement in pixels that is still a click
 */
export function isClickGesture(down: Point | null, up: Point, tolerance: number) {
    if (!down) return false;
    return Math.hypot(up.x - down.x, up.y - down.y) <= tolerance;
}

/**
 * Creates the preview reticle: a frame around the planet under the cursor, with its name.
 * The state goes to `data-state` (hidden / hover); the look and animations are in CSS.
 * @param element - container of the reticle (#targetReticle)
 * @param parts - elements for the planet name and for the line under it
 * @param scrambler - "deciphering" of the name
 * @param config - time of deciphering the name and the start delay in seconds
 * @returns
 *   hover(frame, name): shows the reticle in the frame from bracketFrame(); hide(): hides it
 */
export function createTargetReticle(
    element: HTMLElement,
    parts: { name: HTMLElement; hint: HTMLElement },
    scrambler: Scrambler,
    config: { scrambleDuration: number; scrambleDelay: number },
) {
    let state: 'hidden' | 'hover' = 'hidden';
    let label: string | null = null;
    let room = 0;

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
                room = parts.hint.offsetWidth * LABEL_ROOM;
                scrambler.reveal([parts.name], config.scrambleDuration, config.scrambleDelay);
            }
            element.dataset.side = frame.x + frame.size + room > viewportSize().width ? 'left' : 'right';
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
