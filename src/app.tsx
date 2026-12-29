import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { initCameraUi } from './app/cameraUi.js';
import { showErrorScreen } from './app/support.js';
import { createInfoPanel } from './info/infoPanel.js';
import { createSlideshow } from './info/slideshow.js';
import { createLoadingScreen } from './loading/loadingScreen.js';
import { createSolarScene } from './scene/createSolarScene.ts';
import { bindActions } from './ui/actions.js';
import { Contact } from './ui/contact/Contact.tsx';
import { LowQualitySwitch } from './ui/controls/LowQualitySwitch.tsx';
import { NavButtons } from './ui/controls/NavButtons.tsx';
import { PlanetFocusSwitch } from './ui/controls/PlanetFocusSwitch.tsx';
import { closeTopDialog, initDialogHistory } from './ui/dialogHistory.js';
import { Gallery } from './ui/gallery/Gallery.tsx';
import { PlanetBar } from './ui/planetBar/PlanetBar.tsx';
import { createImagePreloader } from './ui/preloadImages.js';
import { createScrambler } from './ui/scrambleText.js';
import { ScanToast } from './ui/toast/ScanToast.tsx';

const solarScene = createSolarScene(document.getElementById('container3D')!);

/**
 * Wstawia komponent React w miejsce elementu z index.html. Potrzebne tylko do czasu, aż całe UI będzie w React.
 */
function mount(id: string, node: ReactNode) {
    createRoot(document.getElementById(id)!).render(<StrictMode>{node}</StrictMode>);
}

mount('planetBar', <PlanetBar scene={solarScene} />);
mount('navButtons', <NavButtons scene={solarScene} />);
mount('switches', (
    <>
        <LowQualitySwitch scene={solarScene} />
        <PlanetFocusSwitch scene={solarScene} />
    </>
));
mount('toast', <ScanToast scene={solarScene} />);
mount('contactRoot', <Contact />);
mount('galleryRoot', <Gallery />);

const slideshow = createSlideshow();
initCameraUi({
    solarScene,
    scrambler: createScrambler(),
    infoPanel: createInfoPanel({ slideshow, imagePreloader: createImagePreloader() }),
});
initDialogHistory();
bindActions({
    'slide-next': () => slideshow.step(1),
    'slide-prev': () => slideshow.step(-1),
    'dialog-close': closeTopDialog,
});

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
