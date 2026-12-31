import { useEffect, useLayoutEffect, useState } from 'react';
import type { OrderedWorld } from '../lib/orderedWorld.ts';
import { preloadSmallImages } from '../lib/images.ts';
import { issPhotos } from '../lib/issPhotos.ts';
import { addRender, allRenders, removeRender } from '../lib/renders.ts';
import type { Render } from '../lib/renders.ts';
import { useSolar } from '../hooks/useSolar.ts';
import type { SolarScene } from '../scene/createSolarScene.ts';
import type { CookedWorld, Kitchen } from '../scene/kitchen/createKitchen.ts';
import { CityLabel } from './commission/CityLabel.tsx';
import { Commission } from './commission/Commission.tsx';
import { isDialogOpen, openDialogWithHistory, swapTopDialog } from './dialog/dialogHistory.ts';
import { useDialogOpen } from './dialog/useDialogOpen.ts';
import { EntryScreen } from './entry/EntryScreen.tsx';
import { ErrorScreen } from './entry/ErrorScreen.tsx';
import { Gallery } from './gallery/Gallery.tsx';
import { KitchenDialog } from './kitchen/KitchenDialog.tsx';
import { useKitchenLink } from './kitchen/useKitchenLink.ts';
import { markKitchen } from './navigation/address.ts';
import { DepthScale } from './navigation/DepthScale.tsx';
import { Dock } from './navigation/Dock.tsx';
import { Footer } from './navigation/Footer.tsx';
import { PlanetTag } from './navigation/PlanetTag.tsx';
import { Shortcuts } from './navigation/Shortcuts.tsx';
import { TopBar } from './navigation/TopBar.tsx';
import { useAddress } from './navigation/useAddress.ts';
import { usePageTitle } from './navigation/usePageTitle.ts';
import { useNavigationKeys } from './navigation/useNavigationKeys.ts';
import { PlanetPanel } from './planet/PlanetPanel.tsx';
import { PrintSheet } from './print/PrintSheet.tsx';
import { ReviewSky } from './reviews/ReviewSky.tsx';
import { SkyDock } from './reviews/SkyDock.tsx';
import { ScanToast } from './ScanToast.tsx';

/** Time in which a full size render fades in over the scene, in milliseconds. */
const COVER_DELAY = 300;

export function App({ scene }: { scene: SolarScene }) {
    const { hasError, isAway, hasCity, hasNoCity, isLoaded } = useSolar(scene);
    const [isStarted, setIsStarted] = useState(false);
    const [references, setReferences] = useState<Render[]>([]);
    const [step, setStep] = useState(0);
    const [kitchen, setKitchen] = useState<Kitchen | null>(null);
    const [world, setWorld] = useState<OrderedWorld | null>(null);
    const isCommissionOpen = useDialogOpen('commissionDialog');
    const isKitchenOpen = useDialogOpen('kitchenDialog');
    const isPlanetViewerOpen = useDialogOpen('planetViewer');
    const isGalleryViewerOpen = useDialogOpen('galleryViewer');
    const isCovered = isPlanetViewerOpen || isGalleryViewerOpen;
    useNavigationKeys(scene, isStarted);
    const visit = useAddress(scene, isStarted);
    usePageTitle(scene, isStarted);

    useEffect(() => {
        scene.showCity(isStarted && isCommissionOpen ? step : null);
    }, [scene, isStarted, isCommissionOpen, step]);

    useEffect(() => {
        if (!isLoaded) return;
        preloadSmallImages(allRenders().map(({ src }) => src));
        issPhotos().catch(() => {});
    }, [isLoaded]);

    useEffect(() => {
        document.body.toggleAttribute('data-away', isAway);
    }, [isAway]);

    useEffect(() => {
        kitchen?.setOpen(isKitchenOpen);
    }, [kitchen, isKitchenOpen]);

    useEffect(() => {
        kitchen?.keep(world !== null);
        return () => {
            if (world) URL.revokeObjectURL(world.url);
        };
    }, [kitchen, world]);

    useEffect(() => {
        if (isStarted && isCommissionOpen && hasCity) scene.openKitchen().then(setKitchen, () => {});
    }, [scene, isStarted, isCommissionOpen, hasCity]);

    useEffect(() => {
        if (!isCovered) return;
        const timer = setTimeout(() => scene.setCovered(true), COVER_DELAY);
        return () => {
            clearTimeout(timer);
            scene.setCovered(false);
        };
    }, [scene, isCovered]);

    async function openKitchen() {
        setKitchen(await scene.openKitchen());
        if (!isDialogOpen('commissionDialog')) return;
        openDialogWithHistory('kitchenDialog');
        markKitchen(true);
    }

    function order(cooked: CookedWorld) {
        setWorld({ ...cooked, url: URL.createObjectURL(cooked.picture) });
    }

    function start() {
        setIsStarted(true);
        scene.enter();
    }

    function startAtCity() {
        setIsStarted(true);
        scene.enterCity();
    }

    const isArriving = useKitchenLink({ isStarted, hasCity, hasNoCity, isCommissionOpen, startAtCity, openKitchen });

    useLayoutEffect(() => {
        document.body.toggleAttribute('data-arriving', isArriving);
    }, [isArriving]);

    function commissionLike(render: Render) {
        setReferences((liked) => addRender(liked, render));
        openDialogWithHistory('commissionDialog');
    }

    return (
        <>
            <EntryScreen scene={scene} isStarted={isStarted} onStart={start} />
            <TopBar />
            <div id="systemUi">
                <DepthScale scene={scene} />
                <PlanetTag scene={scene} />
                <PlanetPanel scene={scene} onVisit={visit} onCommission={commissionLike} />
                <ReviewSky scene={scene} />
                <SkyDock scene={scene} />
                <Dock scene={scene} />
            </div>
            <CityLabel step={step} world={world} />
            <Footer scene={scene} />
            <div>
                <Gallery onCommission={commissionLike} onFlyTo={isStarted ? visit : undefined} />
                <Commission
                    references={references}
                    onRemoveReference={(render) => setReferences((liked) => removeRender(liked, render))}
                    onAddReference={() => swapTopDialog('galleryDialog')}
                    world={world}
                    onRemoveWorld={() => setWorld(null)}
                    onOpenKitchen={isStarted && hasCity ? openKitchen : undefined}
                    isBeside={isStarted}
                    onStepChange={setStep}
                />
                <Shortcuts />
                <KitchenDialog kitchen={kitchen} onOrder={order} />
            </div>
            <ScanToast scene={scene} />
            <PrintSheet scene={scene} />
            {hasError && <ErrorScreen reason="load" />}
        </>
    );
}
