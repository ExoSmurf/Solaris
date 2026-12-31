import * as THREE from 'three';
import type { warp as warpSettings } from '../../config/settings.ts';

type WarpPhase = 'accelerate' | 'cruise' | 'decelerate' | 'idle';
type WarpConfig = Omit<typeof warpSettings, 'stars'>;

/** Shorter than one frame. */
const JUMP_DURATION = 0.001;

interface WarpCallbacks {
    onCruise?: () => void;
    onDone?: () => void;
}

/**
 * Offset of the camera (to the right, along its X axis) in the given phase of the warp.
 * Speeding up: 0 → distance (ease-in), flight: distance, braking: -distance → 0 (ease-out).
 * @param phase - phase of the warp
 * @param progress - progress of the phase 0..1 (ignored in 'cruise' and 'idle')
 * @param distance - how far the camera flies away from the system
 */
export function warpOffset(phase: WarpPhase, progress: number, distance: number) {
    const u = THREE.MathUtils.clamp(progress, 0, 1);
    if (phase === 'accelerate') return distance * u ** 3;
    if (phase === 'cruise') return distance;
    if (phase === 'decelerate') return -distance * (1 - u) ** 3;
    return 0;
}

/**
 * Speed of the camera (units/s) in the given phase of the warp, matching the derivative of warpOffset.
 * @param phase - phase of the warp
 * @param progress - progress of the phase 0..1
 * @param config - settings of the warp
 */
export function warpSpeed(phase: WarpPhase, progress: number, config: Omit<WarpConfig, 'minCruiseDuration'>) {
    const u = THREE.MathUtils.clamp(progress, 0, 1);
    const { distance, accelerateDuration, decelerateDuration } = config;
    if (phase === 'accelerate') return (3 * distance * u ** 2) / accelerateDuration;
    if (phase === 'cruise') return (3 * distance) / accelerateDuration;
    if (phase === 'decelerate') return (3 * distance * (1 - u) ** 2) / decelerateDuration;
    return 0;
}

/**
 * Wraps a coordinate into the range [-bound, bound] (a star that left on the left comes back on the right).
 * @param value - the coordinate
 * @param bound - half of the width of the range (> 0)
 */
export function wrapCoordinate(value: number, bound: number) {
    const span = 2 * bound;
    return ((((value + bound) % span) + span) % span) - bound;
}

/**
 * Creates the warp between systems: the camera speeds up to the right, flies until the new system is loaded,
 * shows up to the left of it and brakes. It does not move the camera itself, it only computes the offset and the speed.
 * @param settings - settings.warp
 * @param isReduced - whether to change the system at once, without the flight
 * @returns
 *   start({onCruise, onDone}): starts the warp; onCruise is called once, when the old system is out of the frame;
 *   arrive(): the new system is ready, braking can start; update(dt): returns {offset, speed, intensity}
 */
export function createWarpTransition(settings: WarpConfig, isReduced = () => false) {
    let config = settings;
    let phase: WarpPhase = 'idle';
    let elapsed = 0;
    let arrived = false;
    let callbacks: WarpCallbacks = {};

    function enter(next: WarpPhase) {
        phase = next;
        elapsed = 0;
    }

    return {
        get active() { return phase !== 'idle'; },
        get phase() { return phase; },

        start({ onCruise, onDone }: WarpCallbacks = {}) {
            if (phase !== 'idle') return;
            callbacks = { onCruise, onDone };
            arrived = false;
            config = isReduced() ? { distance: 0, accelerateDuration: JUMP_DURATION, minCruiseDuration: 0, decelerateDuration: JUMP_DURATION } : settings;
            enter('accelerate');
        },

        arrive() {
            arrived = true;
        },

        update(dt: number) {
            elapsed += dt;
            if (phase === 'accelerate' && elapsed >= config.accelerateDuration) {
                enter('cruise');
                callbacks.onCruise?.();
            }
            if (phase === 'cruise' && arrived && elapsed >= config.minCruiseDuration) {
                enter('decelerate');
            }
            if (phase === 'decelerate' && elapsed >= config.decelerateDuration) {
                enter('idle');
                callbacks.onDone?.();
            }

            const duration = phase === 'decelerate' ? config.decelerateDuration : config.accelerateDuration;
            const progress = elapsed / duration;
            const speed = warpSpeed(phase, progress, config);
            const maxSpeed = warpSpeed('cruise', 0, config);
            return {
                offset: warpOffset(phase, progress, config.distance),
                speed,
                intensity: maxSpeed > 0 ? speed / maxSpeed : 0,
            };
        },
    };
}

/**
 * Creates the layer of warp stars: streaks fixed to the camera, which move to the left
 * with the speed of the camera and get longer with it (motion blur). The colors are as in the ordinary starfield.
 * @param config - settings.warp.stars
 * @returns
 *   update(dt, speed, intensity, camera): moves the streaks and puts them in front of the camera
 */
export function createWarpStars(config: typeof warpSettings.stars) {
    const { count, nearDepth, farDepth, screenMargin, streakDuration, hue, saturation } = config;
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 8);
    const stars = Array.from({ length: count }, () => ({
        x: THREE.MathUtils.randFloatSpread(2),
        y: THREE.MathUtils.randFloatSpread(2),
        z: -THREE.MathUtils.randFloat(nearDepth, farDepth),
        color: new THREE.Color().setHSL(hue, saturation, Math.random()),
    }));
    let screenSpaceInitialized = false;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    const material = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    const object = new THREE.LineSegments(geometry, material);
    object.frustumCulled = false;
    object.visible = false;

    return {
        object,

        update(dt: number, speed: number, intensity: number, camera: THREE.PerspectiveCamera) {
            object.visible = intensity > 0;
            if (!object.visible) return;

            const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * screenMargin;
            const halfWidth = halfHeight * camera.aspect;
            if (!screenSpaceInitialized) {
                for (const star of stars) {
                    star.x *= halfWidth * -star.z;
                    star.y *= halfHeight * -star.z;
                }
                screenSpaceInitialized = true;
            }

            const streak = speed * streakDuration;
            stars.forEach((star, i) => {
                star.x = wrapCoordinate(star.x - speed * dt, halfWidth * -star.z);
                positions.set([star.x, star.y, star.z, star.x + streak, star.y, star.z], i * 6);
                const { r, g, b } = star.color;
                colors.set([r, g, b, intensity, r, g, b, 0], i * 8);
            });
            geometry.attributes.position.needsUpdate = true;
            geometry.attributes.color.needsUpdate = true;

            object.position.copy(camera.position);
            object.quaternion.copy(camera.quaternion);
        },
    };
}
