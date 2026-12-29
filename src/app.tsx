import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createLoadingScreen } from './loading/loadingScreen.ts';
import { createSolarScene } from './scene/createSolarScene.ts';
import { App } from './ui/App.tsx';
import { initDialogHistory } from './ui/dialogHistory.ts';
import { showErrorScreen } from './ui/error/showErrorScreen.tsx';

const solarScene = createSolarScene(document.getElementById('container3D')!);

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App scene={solarScene} />
    </StrictMode>,
);
initDialogHistory();

const loadingScreen = createLoadingScreen({
    isReady: () => solarScene.getSnapshot().isLoaded,
    onFinished: () => document.getElementById('main')!.classList.add('slideIn'),
});
solarScene.subscribe(() => {
    const { isLoaded, hasError } = solarScene.getSnapshot();
    if (hasError) showErrorScreen('load');
    else if (isLoaded) loadingScreen.systemLoaded();
});

if (new URLSearchParams(location.search).has('test')) {
    Object.assign(window, {
        __solar: {
            get system() { return solarScene.getSnapshot().solarNo; },
            get planet() { return solarScene.getSnapshot().targetIndex; },
            get fov() { return solarScene.debug.camera.fov; },
            get transitionComplete() { return !solarScene.getSnapshot().isBusy; },
            get cameraMode() { return solarScene.getSnapshot().mode; },
            get warping() { return solarScene.getSnapshot().isWarping; },
            get loaded() { return solarScene.getSnapshot().isLoaded; },
            ...solarScene.debug,
        },
    });
}
