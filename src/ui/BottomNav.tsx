import { useSolar } from '../hooks/useSolar.ts';
import type { SolarScene } from '../scene/createSolarScene.ts';
import { Contact } from './contact/Contact.tsx';
import { Gallery } from './gallery/Gallery.tsx';
import { PlanetBar } from './planetBar/PlanetBar.tsx';

export function BottomNav({ scene }: { scene: SolarScene }) {
    const { isBetweenSystems } = useSolar(scene);

    return (
        <div id='navs' className={isBetweenSystems ? 'stowed' : ''}>
            <Contact />
            <div className='planetBarWrapper'>
                <p id='planetBarLabel'>Quick travel (instant if zoomed in):</p>
                <div id='planetBar'>
                    <PlanetBar scene={scene} />
                </div>
            </div>
            <Gallery />
        </div>
    );
}