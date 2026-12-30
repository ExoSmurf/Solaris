import type { Object3D } from 'three';
import type { Axes, Wobble } from '../../config/systems.ts';
import type { CelestialBody } from './body.ts';

const AXES = ['x', 'y', 'z'] as const;

/**
 * Changes the time that has passed since the previous frame into a number of "60 FPS frames".
 * Thanks to this the movement has the same speed whatever the refresh rate of the monitor.
 * @param elapsedMs - time since the previous frame in milliseconds
 * @param maxFrames - upper limit (protects from a jump after coming back to the tab)
 * @param fps - base number of frames per second that we scale to
 * @returns number of frames from 0..maxFrames (0 for negative values and NaN)
 */
export function framesBetween(elapsedMs: number, maxFrames: number, fps = 60) {
    const frames = (elapsedMs * fps) / 1000;
    if (!(frames > 0)) return 0;
    return Math.min(frames, maxFrames);
}

/**
 * Sets the position axes of an object to the values from `values`.
 * @param object - object whose `position` we change in place
 * @param values - new values of the axes (missing ones are skipped)
 * @param resetMissing - true: sets a missing axis to 0; false: leaves it unchanged
 */
function applyPosition(object: Object3D, values: Axes, resetMissing: boolean) {
    for (const axis of AXES) {
        const value = values[axis];
        if (value !== undefined) object.position[axis] = value;
        else if (resetMissing) object.position[axis] = 0;
    }
}

/**
 * Moves a body by one step of the animation: sets the positions, turns it around its own axis and along the orbit.
 * @param body - body to update (changed in place)
 * @param frames - how many 60 FPS frames have passed (see framesBetween)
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
 * Does the wobble for every body that has `wobble` in the config.
 * @param bodies - all bodies of the active system (needed to find the followers)
 * @param frames - how many 60 FPS frames have passed
 */
export function applyWobbles(bodies: CelestialBody[], frames: number) {
    for (const body of bodies) {
        if (body.wobble) stepWobble(body, body.wobble, bodies, frames);
    }
}

/**
 * One step of the wobble: after passing `limit` it changes direction. Turns the body and its followers.
 * @param body - body with the `wobble` configuration; its `wobbleDown` keeps the direction
 * @param bodies - bodies of the system, in which we look for followers by `id`
 * @param frames - how many 60 FPS frames have passed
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
