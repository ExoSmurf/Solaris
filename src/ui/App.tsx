import { useState } from 'react';
import { useSolar } from '../hooks/useSolar.ts';
import type { SolarScene } from '../scene/createSolarScene.ts';
import { BottomNav } from './BottomNav.tsx';
import { LowQualitySwitch } from './controls/LowQualitySwitch.tsx';
import { NavButtons } from './controls/NavButtons.tsx';
import { PlanetFocusSwitch } from './controls/PlanetFocusSwitch.tsx';
import { EntryScreen } from './entry/EntryScreen.tsx';
import { ErrorScreen } from './error/ErrorScreen.tsx';
import { InfoPanel } from './info/InfoPanel.tsx';
import { ScanToast } from './toast/ScanToast.tsx';

export function App({ scene }: { scene: SolarScene }) {
    const { hasError } = useSolar(scene);
    const [isStarted, setIsStarted] = useState(false);

    function start() {
        setIsStarted(true);
        scene.enter();
    }

    return (
        <>
            <EntryScreen scene={scene} isStarted={isStarted} onStart={start} />
            <div id='main' className={isStarted ? 'slideIn' : ''}>
                <p id='navi'>Navigations</p>
                <NavButtons scene={scene} />
                <LowQualitySwitch scene={scene} />
                <PlanetFocusSwitch scene={scene} />
            </div>
            <p id='note'>NOTE: The build is still in beta, sorry for lag :sob:</p>
            <InfoPanel scene={scene} />
            <BottomNav scene={scene} />
            <ScanToast scene={scene} />
            {hasError && <ErrorScreen reason="load" />}
        </>
    );
}