import * as THREE from 'three';
import type { camera as cameraSettings } from '../../config/settings.ts';
import { easeInOutCubic, jitterNoise } from '../math.ts';
import { constellations } from '../../config/constellations.ts';
import type { Point } from '../math.ts';

export type CameraMode = 'intro' | 'overview' | 'travel' | 'follow' | 'focusLock' | 'focusHold' | 'focusZoom' | 'focused' | 'focusOut' | 'toStars' | 'stars';

export type CameraRig = ReturnType<typeof createCameraRig>;

interface RigBody {
    mesh: THREE.Object3D;
    isMoon: boolean;
    radius?: number;
    /** How many times more space than its radius the body takes in the close view. */
    room?: number;
}

interface Options {
    camera: THREE.PerspectiveCamera;
    controls: { target: THREE.Vector3; enabled: boolean; update: (dt: number) => void };
    config: Pick<typeof cameraSettings, 'position' | 'fov' | 'intro' | 'fly' | 'focus' | 'stars'>;
    onChange?: (state: { mode: CameraMode; targetIndex: number }) => void;
    /** Whether the camera should jump to its new place instead of flying. */
    isReduced?: () => boolean;
}

type Action = () => void;

const BUSY_MODES = new Set<CameraMode>(['intro', 'travel', 'focusLock', 'focusHold', 'focusZoom', 'focusOut', 'toStars']);
const FOCUSED_MODES = new Set<CameraMode>(['focusLock', 'focusHold', 'focusZoom', 'focused']);
const PROGRESS_EPSILON = 1e-9;
/** Shorter than one frame. */
const JUMP_DURATION = 0.001;

/**
 * Offset of the point that the camera looks at while locking on a target: jerky shakes, as with a gun sight,
 * which jump `frequency` times a second and fade to zero at the end of the phase.
 * At the start and at the end (elapsed <= 0 and elapsed >= total) the offset is exactly 0.
 * @param elapsed - time since the start of the locking, in seconds
 * @param total - time of the locking in seconds
 * @param wobble - amplitude in world units and number of jumps per second
 * @returns offset to the right (x) and up (y) relative to the camera view
 */
export function lockWobbleOffset(
    elapsed: number,
    total: number,
    { amplitude, frequency }: { amplitude: number; frequency: number },
): Point {
    if (amplitude <= 0 || total <= 0 || elapsed <= 0 || elapsed >= total) return { x: 0, y: 0 };
    const envelope = amplitude * (1 - elapsed / total);
    const tick = Math.floor(elapsed * frequency);
    return {
        x: envelope * jitterNoise(tick * 2 + 1),
        y: envelope * jitterNoise(tick * 2 + 2),
    };
}

/**
 * Index of the planet after (`step` 1) or before (`step` -1) `current`, without the center (index 0) and moons.
 * Goes around at both ends.
 * @returns index of the planet, or 0 when the system has no planets
 */
export function nextPlanetIndex(bodies: { isMoon: boolean }[], current: number, step: 1 | -1 = 1) {
    const planets = bodies.map((_, i) => i).filter((i) => i !== 0 && !bodies[i].isMoon);
    if (planets.length === 0) return 0;
    if (step === 1) return planets.find((i) => i > current) ?? planets[0];
    return planets.filter((i) => i < current).at(-1) ?? planets.at(-1)!;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Point in the sky to which the camera turns to show the constellation with this index.
 */
export function skyLook(index: number, { position, look }: Pick<typeof cameraSettings.stars, 'position' | 'look'>) {
    const from = new THREE.Vector3().copy(position);
    const turn = THREE.MathUtils.degToRad(-constellations[index].turn);
    return new THREE.Vector3().copy(look).sub(from).applyAxisAngle(UP, turn).add(from);
}

/**
 * Creates the camera control with the modes:
 * intro (the camera waits away from the system for the start),
 * overview (orbit around the center), travel (flight to a body), follow (tracking a planet from the default position),
 * focusLock -> focusHold -> focusZoom -> focused (zoom in two phases with a stop), focusOut (zoom out),
 * toStars -> stars (above the system, a view of the sky with reviews).
 * @param options.camera - camera of the scene
 * @param options.controls - OrbitControls used in the overview mode
 * @param options.config - `camera` from config/settings.ts (position.start, fov, fly, focus)
 * @param options.onChange - called on every change of the mode
 * @returns the camera control; the methods are described next to each of them
 */
export function createCameraRig({ camera, controls, config, onChange = () => {}, isReduced = () => false }: Options) {
    const home = new THREE.Vector3().copy(config.position.start);
    const look = new THREE.Vector3();
    const fromLook = new THREE.Vector3();
    const fromPosition = new THREE.Vector3();
    const targetPosition = new THREE.Vector3();
    const skyPosition = new THREE.Vector3().copy(config.stars.position);
    const skyLooks = constellations.map((_, index) => skyLook(index, config.stars));
    const aim = new THREE.Vector3();
    const viewDirection = new THREE.Vector3();
    const viewRight = new THREE.Vector3();
    const viewUp = new THREE.Vector3();

    let bodies: RigBody[] = [];
    let mode: CameraMode = 'overview';
    let targetIndex = 0;
    let skyIndex = 0;
    let progress = 0;
    let duration = 1;
    let fromFov = config.fov.default;
    let toFov = config.fov.default;
    let afterFocusOut: Action | null = null;
    let refocusOnArrival = false;
    let lockElapsed = 0;
    let shift = 0;

    function addScreenOffset(point: THREE.Vector3, { x, y }: Point) {
        viewDirection.subVectors(point, camera.position).normalize();
        viewRight.crossVectors(viewDirection, camera.up).normalize();
        viewUp.crossVectors(viewRight, viewDirection).normalize();
        point.addScaledVector(viewRight, x).addScaledVector(viewUp, y);
    }

    function setMode(next: CameraMode) {
        mode = next;
        controls.enabled = mode === 'overview';
        onChange({ mode, targetIndex });
    }

    function isBusy() {
        return BUSY_MODES.has(mode);
    }

    function targetWorld(out: THREE.Vector3) {
        return bodies[targetIndex].mesh.getWorldPosition(out);
    }

    function startPhase(nextMode: CameraMode, phaseDuration: number) {
        progress = 0;
        duration = isReduced() ? JUMP_DURATION : phaseDuration;
        setMode(nextMode);
    }

    function startTravel(index: number, travelDuration: number, refocus: boolean) {
        fromLook.copy(look);
        fromPosition.copy(camera.position);
        targetIndex = index;
        refocusOnArrival = refocus;
        startPhase('travel', travelDuration);
    }

    function flyToStars(index: number) {
        const isThere = mode === 'stars';
        fromLook.copy(look);
        fromPosition.copy(camera.position);
        targetIndex = 0;
        skyIndex = index;
        startPhase('toStars', isThere ? config.stars.panDuration : config.stars.duration);
    }

    function startFov(to: number, nextMode: CameraMode, phaseDuration: number) {
        fromFov = camera.fov;
        toFov = to;
        startPhase(nextMode, phaseDuration);
    }

    /**
     * Field of view in which the planet takes the part of the screen given by `focus.fill`.
     */
    function closeUpFov() {
        const { radius, room = 1 } = bodies[targetIndex];
        if (!radius) return config.fov.min;
        const { height, width } = config.focus.fill;
        const distance = camera.position.distanceTo(targetWorld(targetPosition));
        const halfAngle = Math.atan((radius * room) / (2 * distance * Math.min(height, width * camera.aspect)));
        return Math.min(THREE.MathUtils.radToDeg(halfAngle * 2), config.fov.max);
    }

    /**
     * Moves the whole picture sideways, so the planet stands next to the panel. 0 is the middle, 1 is the full shift.
     */
    function setShift(amount: number) {
        shift = amount;
        if (shift === 0) camera.clearViewOffset();
        else camera.setViewOffset(camera.aspect, 1, -config.focus.shift.x * camera.aspect * shift, -config.focus.shift.y * shift, camera.aspect, 1);
    }

    function startFocus() {
        lockElapsed = 0;
        startFov(config.fov.lock, 'focusLock', config.focus.lockDuration);
    }

    function startUnfocus(action: Action | null) {
        afterFocusOut = action;
        startFov(config.fov.default, 'focusOut', config.focus.outDuration);
    }

    function advanceProgress(dt: number) {
        progress = progress + dt / duration;
        if (progress > 1 - PROGRESS_EPSILON) progress = 1;
        return easeInOutCubic(progress);
    }

    function finishTravel() {
        if (targetIndex === 0) {
            controls.target.copy(look);
            setMode('overview');
            return;
        }
        setMode('follow');
        if (refocusOnArrival) {
            refocusOnArrival = false;
            startFocus();
        }
    }

    function finishPhase() {
        if (mode === 'focusLock') {
            startPhase('focusHold', config.focus.holdDuration);
        } else if (mode === 'focusHold') {
            startFov(closeUpFov(), 'focusZoom', config.focus.zoomDuration);
        } else if (mode === 'focusZoom') {
            setMode('focused');
        } else if (mode === 'focusOut') {
            setMode('follow');
            const action = afterFocusOut;
            afterFocusOut = null;
            if (action) action();
        }
    }

    function showOverview() {
        if (isBusy() || mode === 'overview') return false;
        const fly = () => startTravel(0, config.fly.duration, false);
        if (mode === 'focused') startUnfocus(fly);
        else fly();
        return true;
    }

    return {
        /** Current mode of the camera */
        get mode() {
            return mode;
        },

        /** Whether a flight is going on, after which the camera zooms in by itself (going from focus to focus) */
        get refocusing() {
            return mode === 'travel' && refocusOnArrival;
        },

        /** Progress of the current phase from 0..1 (e.g. how far the locking has got) */
        get phaseProgress() {
            return progress;
        },

        /** Index of the tracked body in the active system (0 = central body) */
        get targetIndex() {
            return targetIndex;
        },

        /** Index of the constellation that the camera looks at, at the stars or on the way there. */
        get skyIndex() {
            return skyIndex;
        },

        /**
         * Whether the camera is moving (flight, phases of zooming in, or zooming out).
         */
        isBusy,

        /**
         * Whether the camera is zoomed in or is zooming in right now.
         */
        isFocused() {
            return FOCUSED_MODES.has(mode);
        },

        /**
         * Sets the bodies of a new system and switches the camera at once to the orbit around the center, at the default position.
         * @param list - bodies of the system, the center at index 0
         */
        setBodies(list: RigBody[]) {
            bodies = list;
            targetIndex = 0;
            afterFocusOut = null;
            refocusOnArrival = false;
            camera.position.copy(home);
            camera.fov = config.fov.default;
            setShift(0);
            camera.updateProjectionMatrix();
            if (bodies.length > 0) targetWorld(look);
            controls.target.copy(look);
            setMode('overview');
        },

        /**
         * Moves the camera back to the start position. It stays there until somebody calls `enter`.
         */
        waitForEntry() {
            camera.position.copy(config.intro.start);
            camera.lookAt(look);
            setMode('intro');
        },

        /**
         * Flight into the system: from the start position to the orbit around the center.
         * @param options - isInstant: no flight, the camera is there in the next frame
         * @returns false when the camera is not waiting for the start
         */
        enter({ isInstant = false }: { isInstant?: boolean } = {}) {
            if (mode !== 'intro') return false;
            startTravel(0, config.intro.duration, false);
            if (isInstant) progress = 1;
            return true;
        },

        /**
         * Starts a smooth flight to a body. Index 0 means going back to the orbit around the center.
         * If the camera is zoomed in: it zooms out, flies to the new planet and zooms in on it again.
         * @param index - index of the body in the active system
         * @param options - fast: a shorter flight (choice from the planet bar)
         * @returns false when the choice is ignored (a move is going on, a moon, no such body, the same body)
         */
        select(index: number, { fast = false }: { fast?: boolean } = {}) {
            if (isBusy() || !bodies[index]) return false;
            if (index === 0) return showOverview();
            if (bodies[index].isMoon) return false;
            if (index === targetIndex && mode !== 'overview') return false;
            const travelDuration = fast ? config.fly.barDuration : config.fly.duration;
            if (mode === 'focused') startUnfocus(() => startTravel(index, travelDuration, true));
            else startTravel(index, travelDuration, false);
            return true;
        },

        /**
         * Starts going back to the orbit around the central body (without zooming in again).
         * @returns false when the camera is already orbiting or is moving
         */
        showOverview,

        /**
         * Flies above the system and turns to the constellation with this index.
         * @returns false when the camera is moving or already there
         */
        showStars(index = 0) {
            if (isBusy() || (mode === 'stars' && index === skyIndex)) return false;
            if (mode === 'focused') startUnfocus(() => flyToStars(index));
            else flyToStars(index);
            return true;
        },

        /**
         * Turns the zoom on the tracked planet on or off.
         * @param on - true: zoom in (two phases with a stop); false: zoom out
         * @param options - then: called after the zoom out ends (only with on = false)
         * @returns false when the change is not possible (a move is going on, orbit around the center, already in this state)
         */
        setFocus(on: boolean, { then = null }: { then?: Action | null } = {}) {
            if (isBusy()) return false;
            if (on && mode === 'follow') {
                startFocus();
                return true;
            }
            if (!on && mode === 'focused') {
                startUnfocus(then);
                return true;
            }
            return false;
        },

        /**
         * Moves the camera by one step of the animation.
         * @param dt - time since the previous frame in seconds
         */
        update(dt: number) {
            if (bodies.length === 0 || mode === 'intro' || mode === 'stars') return;

            if (mode === 'overview') {
                targetWorld(look);
                controls.target.copy(look);
                controls.update(dt);
                return;
            }

            if (mode === 'travel') {
                const t = advanceProgress(dt);
                look.lerpVectors(fromLook, targetWorld(targetPosition), t);
                camera.position.lerpVectors(fromPosition, home, t);
                camera.lookAt(look);
                if (progress >= 1) finishTravel();
                return;
            }

            if (mode === 'toStars') {
                const t = advanceProgress(dt);
                look.lerpVectors(fromLook, skyLooks[skyIndex], t);
                camera.position.lerpVectors(fromPosition, skyPosition, t);
                camera.lookAt(look);
                if (progress >= 1) setMode('stars');
                return;
            }

            targetWorld(look);
            aim.copy(look);
            if (mode === 'focusZoom') toFov = closeUpFov();
            if (mode === 'focused') {
                camera.fov = closeUpFov();
                camera.updateProjectionMatrix();
            }
            if (mode === 'focusLock') {
                lockElapsed += dt;
                const offset = lockWobbleOffset(lockElapsed, duration, config.focus.wobble);
                addScreenOffset(aim, offset);
            }
            camera.lookAt(aim);

            if (!isBusy()) return;

            const t = advanceProgress(dt);
            if (mode !== 'focusHold') {
                camera.fov = THREE.MathUtils.lerp(fromFov, toFov, t);
                if (mode === 'focusZoom') setShift(t);
                if (mode === 'focusOut' && shift > 0) setShift(1 - t);
                camera.updateProjectionMatrix();
            }
            if (progress >= 1) finishPhase();
        },
    };
}
