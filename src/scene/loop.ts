import { Vector3 } from 'three';
import { motion as motionConfig } from '../config/settings.ts';
import { isMotionReduced } from '../lib/reducedMotion.ts';
import { framesBetween } from './world/motion.ts';
import type { CameraRig } from './camera/cameraRig.ts';
import type { createWarpStars, createWarpTransition } from './camera/warpTransition.ts';
import type { createStarfield } from './backdrop.ts';
import type { Courier } from './courier/createCourier.ts';
import type { CityVisit } from './city/cityVisit.ts';
import type { Engine } from './engine.ts';
import type { Constellations } from './world/constellation.ts';
import type { SurfaceView } from './world/surfaceView.ts';
import type { createStationLine } from './hud/stationLine.ts';
import type { LoadedSystem } from './systemLoader.ts';

interface Deps {
    engine: Engine;
    cameraRig: CameraRig;
    hud: { update: (dt: number) => void };
    picker: { update: () => void };
    surfaceView: SurfaceView;
    stationLine: ReturnType<typeof createStationLine>;
    constellations: Constellations;
    warp: ReturnType<typeof createWarpTransition>;
    warpStars: ReturnType<typeof createWarpStars>;
    starfield: ReturnType<typeof createStarfield>;
    cityVisit: CityVisit;
    getCourier: () => Courier | null;
    getSystem: () => LoadedSystem | null;
}

/**
 * Whether the device is mobile (then the animation is turned off).
 */
function isMobile() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

/**
 * The main animation loop: camera, HUD, planet movement, aiming and render with the warp.
 * While the camera turns away to the city, the system slows down, and it stands still until the camera is back.
 * With reduced motion the planets stand still all the time.
 * Without a graphics card, the entry screen under the intro is drawn only once.
 */
export function createRenderLoop({ engine, cameraRig, hud, picker, surfaceView, stationLine, constellations, warp, warpStars, starfield, cityVisit, getCourier, getSystem }: Deps) {
    const vignette = document.getElementById('warpVignette')!;
    const warpShift = new Vector3();
    let lastFrameTime = 0;
    let request: number | null = null;
    let isCovered = false;
    let hasDrawnIntro = false;

    /** Goes before the scene, because it uses the same canvas for a moment. */
    function drawCourier(dt: number) {
        const courier = getCourier();
        courier?.update(dt);
        courier?.draw();
    }

    /**
     * Renders a frame with the camera offset and the warp star streaks.
     * The offset works only for the time of the render, so it does not interfere with the camera state.
     */
    function renderWithWarp(dt: number) {
        const { offset, speed, intensity } = warp.update(dt);
        const { camera } = engine;
        warpShift.set(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(offset);
        camera.position.add(warpShift);
        starfield.material.opacity = 1 - intensity;
        constellations.setOpacity(1 - intensity);
        vignette.style.opacity = String(Math.max(intensity, cityVisit.flash));
        warpStars.update(dt, speed, intensity, camera);
        drawCourier(dt);
        cityVisit.apply();
        starfield.setFov(camera.fov);
        if (!isCovered) engine.render({ glow: cityVisit.glow, direct: cityVisit.isAtKitchen });
        cityVisit.restore();
        camera.position.sub(warpShift);
    }

    function animate(time: number) {
        request = null;
        if (!getSystem() && !warp.active) return;
        request = requestAnimationFrame(animate);
        if (engine.isSoftware && cameraRig.mode === 'intro') {
            lastFrameTime = time;
            if (hasDrawnIntro) return;
            hasDrawnIntro = true;
        }

        const frames = framesBetween(time - lastFrameTime, motionConfig.maxFrames, motionConfig.fps);
        const dt = frames / motionConfig.fps;
        lastFrameTime = time;

        const system = getSystem();
        cityVisit.update(dt);
        const pace = 1 - cityVisit.turn;
        if (system && pace > 0) {
            engine.orbit.autoRotate = !isMotionReduced();
            surfaceView.release();
            system.update(isMotionReduced() ? 0 : frames * pace);
            cameraRig.update(dt * pace);
            engine.camera.updateMatrixWorld();
            surfaceView.update(dt * pace);
            for (const survey of system.surveys) survey.update(dt * pace, engine.camera);
            stationLine.update(dt);
            constellations.update(dt);
            hud.update(dt);
        }
        starfield.setLens(system?.solarNo === 2 && pace > 0 ? system.bodies[0] : null);
        starfield.update(dt);
        picker.update();
        renderWithWarp(dt);
    }

    return {
        /** Starts the loop if it is not running yet. */
        start() {
            if (request !== null || isMobile()) return;
            lastFrameTime = performance.now();
            request = requestAnimationFrame(animate);
        },

        /** While a window covers the whole page, everything still moves, but nothing is drawn. */
        setCovered(covered: boolean) {
            isCovered = covered;
        },

        /** Stops the loop. */
        stop() {
            if (request !== null) cancelAnimationFrame(request);
            request = null;
        },
    };
}
