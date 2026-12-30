import { easeOutCubic, jitterNoise } from '../math.ts';
import type { Frame, Point } from '../math.ts';
import type { CameraMode } from '../camera/cameraRig.ts';

interface Position extends Point {
    z: number;
}

export interface BracketsState {
    visibility: 'selected' | 'searching' | 'closing' | 'locked' | 'fading' | 'hidden';
    closing: number;
}

interface Parts {
    coordinates: HTMLElement;
    delta: HTMLElement;
    progress: HTMLElement;
}

interface Readout {
    coordinates: string;
    delta: string;
    progress: number;
}

const COORDINATE_DECIMALS = 1;
const DELTA_DECIMALS = 2;

/**
 * Formats a position as "[x, y, z]".
 * @param position - position of the planet in the world
 * @returns e.g. "[3.0, 0.0, -1.2]"
 */
export function formatCoordinates({ x, y, z }: Position) {
    const format = (value: number) => {
        const text = value.toFixed(COORDINATE_DECIMALS);
        return text === `-${(0).toFixed(COORDINATE_DECIMALS)}` ? (0).toFixed(COORDINATE_DECIMALS) : text;
    };
    return `[${format(x)}, ${format(y)}, ${format(z)}]`;
}

/**
 * Chooses the state of the brackets based on the camera mode.
 * During a flight from focus to focus the brackets "search": they close in only up to `searchClosing`.
 * The locking goes on from this point to the full closing, so there is no jump between the phases.
 * @param mode - camera mode from cameraRig
 * @param phaseProgress - progress of the current phase of the camera 0..1
 * @param refocusing - whether a flight that ends with an automatic zoom in is going on (cameraRig.refocusing)
 * @param searchClosing - how much the brackets close in during the search, 0..1
 * @returns
 *   selected: a calm frame around the chosen planet; searching: searching in a large area; closing: locking; locked: target locked; fading: fade away; hidden: hidden
 */
export function lockBracketsState(
    mode: CameraMode,
    phaseProgress: number,
    refocusing: boolean,
    searchClosing: number,
): BracketsState {
    if (mode === 'travel' && refocusing) {
        return { visibility: 'searching', closing: searchClosing * easeOutCubic(phaseProgress) };
    }
    if (mode === 'focusLock') {
        return { visibility: 'closing', closing: searchClosing + (1 - searchClosing) * phaseProgress };
    }
    if (mode === 'follow') return { visibility: 'selected', closing: 1 };
    if (mode === 'focusHold') return { visibility: 'locked', closing: 1 };
    if (mode === 'focusZoom') return { visibility: 'fading', closing: 1 };
    return { visibility: 'hidden', closing: 0 };
}

/**
 * Fake coordinates during the search: a point from the searched area around the planet, changed on every tick.
 * @param position - true position of the planet
 * @param spread - radius of the searched area in world units
 * @param tick - number of the step (changes a few times a second); the same tick gives the same point
 * @returns a point at most `spread` away on every axis
 */
export function searchCoordinates(position: Position, spread: number, tick: number): Position {
    return {
        x: position.x + spread * jitterNoise(tick * 3 + 1),
        y: position.y + spread * jitterNoise(tick * 3 + 2),
        z: position.z + spread * jitterNoise(tick * 3 + 3),
    };
}

/**
 * Radius of the area covered by the brackets, converted from pixels to world units at the distance of the planet.
 * @param frameSize - side of the bracket square in pixels
 * @param worldRadius - radius of the planet in world units
 * @param pixelRadius - radius of the planet on the screen in pixels
 * @returns radius of the area in world units (0 when the planet has no size on the screen)
 */
export function searchSpread(frameSize: number, worldRadius: number, pixelRadius: number) {
    if (!(pixelRadius > 0)) return 0;
    return (frameSize / 2) * (worldRadius / pixelRadius);
}

/**
 * Speed of the movement of the planet between two frames.
 * @param previous - position in the previous frame
 * @param current - position in this frame
 * @param dt - time between the frames in seconds
 * @returns world units per second (0 when dt is not positive)
 */
export function movementSpeed(previous: Position, current: Position, dt: number) {
    if (!(dt > 0)) return 0;
    const dx = current.x - previous.x;
    const dy = current.y - previous.y;
    const dz = current.z - previous.z;
    return Math.hypot(dx, dy, dz) / dt;
}

/**
 * Smooths a value, so the number on the screen does not jump every frame (exponential moving average).
 * @param previous - previous smoothed value
 * @param next - new raw value
 * @param smoothing - 0..1; the closer to 1, the slower it reacts
 * @returns new smoothed value
 */
export function smoothValue(previous: number, next: number, smoothing: number) {
    return previous * smoothing + next * (1 - smoothing);
}

/**
 * Formats a speed as "Δ 0.42 u/s".
 * @param speed - world units per second
 */
export function formatDelta(speed: number) {
    return `Δ ${speed.toFixed(DELTA_DECIMALS)} u/s`;
}

/**
 * Connects the brackets to a DOM element: a container with four corners, coordinates in the top right corner,
 * and the speed and a progress bar in the bottom left corner. Changes the DOM only on a change.
 * @param element - container of the brackets (e.g. #lockBrackets)
 * @param parts
 *   coordinates: label of the coordinates; delta: label of the speed; progress: fill of the progress bar
 */
export function createLockBrackets(element: HTMLElement, parts: Parts) {
    const last: Record<string, string | null> = { visibility: null, transform: null, size: null, coordinates: null, delta: null, progress: null };

    function write(key: string, value: string, apply: (value: string) => void) {
        if (value === last[key]) return;
        apply(value);
        last[key] = value;
    }

    return {
        /**
         * Shows the brackets in the given state and frame together with the readouts.
         * @param state - result of lockBracketsState()
         * @param frame - result of bracketFrame(), or null when the planet is out of the frame
         * @param readout - texts and progress of the locking 0..1
         */
        show(state: BracketsState, frame: Frame | null, readout: Readout) {
            const visibility = frame ? state.visibility : 'hidden';
            write('visibility', visibility, (v) => { element.dataset.state = v; });
            if (!frame || visibility === 'hidden') return;

            write('coordinates', readout.coordinates, (v) => { parts.coordinates.textContent = v; });
            write('delta', readout.delta, (v) => { parts.delta.textContent = v; });
            const progress = Math.min(Math.max(readout.progress, 0), 1).toFixed(3);
            write('progress', progress, (v) => { parts.progress.style.transform = `scaleX(${v})`; });

            write('transform', `translate(${frame.x.toFixed(1)}px, ${frame.y.toFixed(1)}px)`, (v) => { element.style.transform = v; });
            write('size', `${frame.size.toFixed(1)}px`, (v) => {
                element.style.width = v;
                element.style.height = v;
            });
        },
    };
}
