import { Vector3 } from 'three';
import type { Points, PointsMaterial } from 'three';
import { motion as motionConfig } from '../config/settings.js';
import { framesBetween } from '../motion/motion.js';
import type { CameraRig } from '../camera/cameraRig.js';
import type { createWarpStars, createWarpTransition } from '../camera/warpTransition.js';
import type { Engine } from './engine.ts';
import type { LoadedSystem } from './systemLoader.ts';

interface Deps {
    engine: Engine;
    cameraRig: CameraRig;
    hud: { update: (dt: number) => void };
    picker: { update: () => void };
    warp: ReturnType<typeof createWarpTransition>;
    warpStars: ReturnType<typeof createWarpStars>;
    starfield: Points;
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
export function createRenderLoop({ engine, cameraRig, hud, picker, warp, warpStars, starfield, getSystem, isLowQuality }: Deps) {
    const vignette = document.getElementById('warpVignette')!;
    const starMaterial = starfield.material as PointsMaterial;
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
        starMaterial.opacity = 1 - intensity;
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
            cameraRig.update(dt);
            hud.update(dt);
            system.update(frames);
        }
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
