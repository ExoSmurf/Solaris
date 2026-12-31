import * as THREE from 'three';
import { viewportSize } from '../lib/viewport.ts';

export interface Point {
    x: number;
    y: number;
}

export interface Frame extends Point {
    size: number;
}

interface FrameConfig {
    padding: number;
    minSize: number;
    startScale: number;
}

/**
 * Curve that smooths movement: slow start, fast middle, slow end.
 * @param t - progress of the movement (clamped to the range 0..1)
 * @returns smoothed progress from 0..1
 */
export function easeInOutCubic(t: number) {
    const x = THREE.MathUtils.clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Ease-out: fast start, soft stop (the brackets "ride up" to the target).
 * @param t - progress 0..1 (clamped)
 * @returns smoothed progress 0..1
 */
export function easeOutCubic(t: number) {
    const x = Math.min(Math.max(t, 0), 1);
    return 1 - Math.pow(1 - x, 3);
}

/**
 * Deterministic "random" number for the given number (the same number always gives the same value).
 * @param n - any integer
 * @returns a value from -1..1
 */
export function jitterNoise(n: number) {
    const s = Math.sin(n * 12.9898) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
}

/**
 * Random-looking number from 0 to 1, always the same for the same seed.
 */
export function randomFrom(seed: number) {
    return (jitterNoise(seed) + 1) / 2;
}

/**
 * Approximate radius of the planet on the screen in pixels.
 * @param worldRadius - radius of the planet in world units
 * @param distance - distance of the camera from the middle of the planet
 * @param fovDegrees - vertical field of view of the camera in degrees
 * @param viewportHeight - height of the render area in pixels
 * @returns radius in pixels (0 when the distance is not positive)
 */
export function screenRadius(worldRadius: number, distance: number, fovDegrees: number, viewportHeight: number) {
    if (!(distance > 0)) return 0;
    const halfHeight = Math.tan((fovDegrees * Math.PI) / 360) * distance;
    return (worldRadius / halfHeight) * (viewportHeight / 2);
}

/**
 * Computes the square with the brackets in its corners: from the size of the screen (closing = 0) to the width of the planet (closing = 1).
 * @param center - middle of the planet on the screen in pixels
 * @param radius - radius of the planet on the screen in pixels
 * @param viewport - size of the render area
 * @param closing - progress of the closing 0..1
 * @param config - `hud.brackets` from config/settings.ts
 * @returns top left corner and side of the square in pixels
 */
export function bracketFrame(
    center: Point,
    radius: number,
    viewport: { width: number; height: number },
    closing: number,
    config: FrameConfig,
): Frame {
    const target = Math.max(radius * 2 * config.padding, config.minSize);
    const start = Math.max(viewport.width, viewport.height, target) * config.startScale;
    const size = start + (target - start) * easeOutCubic(closing);
    return { x: center.x - size / 2, y: center.y - size / 2, size };
}

const scratch = new THREE.Vector3();

/**
 * Projects the middle of a body onto the screen, in pixels.
 * @param position - position in the world
 * @param worldRadius - radius of the body in world units
 * @returns null when out of the frame
 */
export function projectToScreen(position: THREE.Vector3, worldRadius: number, camera: THREE.PerspectiveCamera) {
    scratch.copy(position).project(camera);
    if (scratch.z < -1 || scratch.z > 1) return null;
    return {
        center: {
            x: ((scratch.x + 1) / 2) * viewportSize().width,
            y: ((1 - scratch.y) / 2) * viewportSize().height,
        },
        radius: screenRadius(worldRadius, camera.position.distanceTo(position), camera.fov, viewportSize().height),
    };
}

/**
 * Frame around a body on the screen: projection of the middle, radius in pixels and the square from bracketFrame.
 * @param closing - progress of the frame closing 0..1
 * @returns null when the body is out of the frame
 */
export function frameAround(position: THREE.Vector3, worldRadius: number, camera: THREE.PerspectiveCamera, closing: number, config: FrameConfig) {
    const placement = projectToScreen(position, worldRadius, camera);
    if (!placement) return null;
    const viewport = viewportSize();
    return { ...placement, frame: bracketFrame(placement.center, placement.radius, viewport, closing, config) };
}
