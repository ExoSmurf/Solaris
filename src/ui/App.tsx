import { useEffect, useState } from 'react';
import type { Render } from '../lib/renders.ts';
import { useSolar } from '../hooks/useSolar.ts';
import type { SolarScene } from '../scene/createSolarScene.ts';
import { CityLabel } from './commission/CityLabel.tsx';
import { Commission } from './commission/Commission.tsx';
import { openDialogWithHistory } from './dialog/dialogHistory.ts';
import { useDialogOpen } from './dialog/useDialogOpen.ts';
import { EntryScreen } from './EntryScreen.tsx';
import { ErrorScreen } from './ErrorScreen.tsx';
import { Gallery } from './gallery/Gallery.tsx';
import { DepthScale } from './navigation/DepthScale.tsx';
import { Dock } from './navigation/Dock.tsx';
import { Footer } from './navigation/Footer.tsx';
import { PlanetTag } from './navigation/PlanetTag.tsx';
import { TopBar } from './navigation/TopBar.tsx';
import { useAddress } from './navigation/useAddress.ts';
import { useNavigationKeys } from './navigation/useNavigationKeys.ts';
import { PlanetPanel } from './planet/PlanetPanel.tsx';
import { ReviewSky } from './reviews/ReviewSky.tsx';
import { SkyDock } from './reviews/SkyDock.tsx';
import { ScanToast } from './ScanToast.tsx';

export function App({ scene }: { scene: SolarScene }) {
    const { hasError, isAway } = useSolar(scene);
    const [isStarted, setIsStarted] = useState(false);
    const [reference, setReference] = useState<Render | null>(null);
    const [step, setStep] = useState(0);
    const isCommissionOpen = useDialogOpen('commissionDialog');
    useNavigationKeys(scene, isStarted);
    const visit = useAddress(scene, isStarted);

    useEffect(() => {
        scene.showCity(isStarted && isCommissionOpen ? step : null);
    }, [scene, isStarted, isCommissionOpen, step]);

    useEffect(() => {
        document.body.toggleAttribute('data-away', isAway);
    }, [isAway]);

    function start() {
        setIsStarted(true);
        scene.enter();
    }

    function commissionLike(render: Render) {
        setReference(render);
        openDialogWithHistory('commissionDialog');
    }

    return (
        <>
            <EntryScreen scene={scene} isStarted={isStarted} onStart={start} />
            <TopBar />
            <div id="systemUi">
                <DepthScale scene={scene} />
                <PlanetTag scene={scene} />
                <PlanetPanel scene={scene} onCommission={commissionLike} />
                <ReviewSky scene={scene} />
                <SkyDock scene={scene} />
                <Dock scene={scene} />
            </div>
            <CityLabel step={step} />
            <Footer scene={scene} />
            <div>
                <Gallery onCommission={commissionLike} onFlyTo={isStarted ? visit : undefined} />
                <Commission reference={reference} onRemoveReference={() => setReference(null)} isBeside={isStarted} onStepChange={setStep} />
            </div>
            <ScanToast scene={scene} />
            {hasError && <ErrorScreen reason="load" />}
        </>
    );
}
