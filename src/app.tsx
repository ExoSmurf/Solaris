import { StrictMode, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createSolarScene } from './scene/createSolarScene.ts';
import type { SolarScene } from './scene/createSolarScene.ts';
import { App } from './ui/App.tsx';
import { showErrorScreen } from './ui/entry/ErrorScreen.tsx';
import { Hud } from './ui/Hud.tsx';
import { initDialogHistory } from './ui/dialog/dialogHistory.ts';
import { linkedWorld } from './ui/kitchen/useKitchenLink.ts';

/**
 * With `?test` in the address, exposes the scene state as `window.__solar`. The e2e tests use it.
 */
function exposeForTests(scene: SolarScene) {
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
            get hasCity() { return scene.getSnapshot().hasCity; },
            get hasCourier() { return scene.getSnapshot().hasCourier; },
            ...scene.debug,
        },
    });
}

function SolarPage() {
    const container = useRef<HTMLDivElement>(null);
    const [scene, setScene] = useState<SolarScene | null>(null);

    useLayoutEffect(() => {
        const newScene = createSolarScene(container.current!, linkedWorld);
        exposeForTests(newScene);
        setScene(newScene);

        return () => {
            newScene.dispose();
        };
    }, []);

    return (
        <>
            <Hud />
            <div id="container3D" ref={container} />
            {scene && <App scene={scene} />}
        </>
    );
}

createRoot(document.getElementById('root')!, {
    onUncaughtError(error) {
        console.error(error);
        showErrorScreen(String(error).includes('WebGL') ? 'webgl' : 'crash');
    },
}).render(
    <StrictMode>
        <SolarPage />
    </StrictMode>,
);
initDialogHistory();
