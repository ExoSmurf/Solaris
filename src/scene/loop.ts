import { Vector3 } from 'three';
import { motion as motionConfig } from '../config/settings.ts';
import { framesBetween } from './world/motion.ts';
import type { CameraRig } from './camera/cameraRig.ts';
import type { createWarpStars, createWarpTransition } from './camera/warpTransition.ts';
import type { createStarfield } from './backdrop.ts';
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
    getSystem: () => LoadedSystem | null;
    isLowQuality: () => boolean;
}

/**
 * Czy urządzenie jest mobilne (wtedy animacja jest wyłączona).
 */
function isMobile() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

/**
 * Główna pętla animacji: kamera, HUD, ruch planet, celowanie i render z przelotem.
 */
export function createRenderLoop({ engine, cameraRig, hud, picker, surfaceView, stationLine, constellations, warp, warpStars, starfield, getSystem, isLowQuality }: Deps) {
    const vignette = document.getElementById('warpVignette')!;
    const warpShift = new Vector3();
    let lastFrameTime = 0;
    let request: number | null = null;

    /**
     * Renderuje klatkę z przesunięciem kamery i smugami gwiazd przelotu.
     * Przesunięcie działa tylko na czas renderu, żeby nie mieszać w stanie kamery.
     */
    function renderWithWarp(dt: number) {
        const { offset, speed, intensity } = warp.update(dt);
        const { camera } = engine;
        warpShift.set(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(offset);
        camera.position.add(warpShift);
        starfield.material.opacity = 1 - intensity;
        constellations.setOpacity(1 - intensity);
        vignette.style.opacity = String(intensity);
        warpStars.update(dt, speed, intensity, camera);
        engine.render(isLowQuality());
        camera.position.sub(warpShift);
    }

    function animate(time: number) {
        request = null;
        if (!getSystem() && !warp.active) return;
        request = requestAnimationFrame(animate);

        const frames = framesBetween(time - lastFrameTime, motionConfig.maxFrames, motionConfig.fps);
        const dt = frames / motionConfig.fps;
        lastFrameTime = time;

        const system = getSystem();
        if (system) {
            surfaceView.release();
            system.update(frames);
            cameraRig.update(dt);
            engine.camera.updateMatrixWorld();
            surfaceView.update(dt);
            for (const survey of system.surveys) survey.update(dt, engine.camera);
            stationLine.update(dt);
            constellations.update(dt);
            hud.update(dt);
            starfield.setFov(engine.camera.fov);
            starfield.setLens(system.solarNo === 2 ? system.bodies[0] : null);
        }
        starfield.update(dt);
        picker.update();
        renderWithWarp(dt);
    }

    return {
        /** Uruchamia pętlę, jeśli jeszcze nie działa. */
        start() {
            if (request !== null || isMobile()) return;
            lastFrameTime = performance.now();
            request = requestAnimationFrame(animate);
        },

        /** Zatrzymuje pętlę. */
        stop() {
            if (request !== null) cancelAnimationFrame(request);
            request = null;
        },
    };
}
