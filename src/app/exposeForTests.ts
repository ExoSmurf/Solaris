import type { SolarScene } from '../scene/createSolarScene.ts';

/**
 * Przy `?test` w adresie wystawia stan sceny jako `window.__solar`. Korzystają z tego testy e2e.
 */
export function exposeForTests(scene: SolarScene) {
    if (!new URLSearchParams(location.search).has('test')) return;
    Object.assign(window, {
        __solar: {
            get system() { return scene.getSnapshot().solarNo; },
            get planet() { return scene.getSnapshot().targetIndex; },
            get fov() { return scene.debug.camera.fov; },
            get transitionComplete() { return !scene.getSnapshot().isBusy; },
            get cameraMode() { return scene.getSnapshot().mode; },
            get warping() { return scene.getSnapshot().isWarping; },
            get loaded() { return scene.getSnapshot().isLoaded; },
            ...scene.debug,
        },
    });
}
